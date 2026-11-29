import {
  createHash,
  createHmac,
  randomInt as nodeRandomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto"
import { z } from "zod"
import { env } from "../../config/env.js"
import {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_SECONDS,
} from "../../config/auth.js"
import { redisClient } from "../../lib/redis.js"
import { sendEmail, type EmailMessage } from "../gmailService.js"
import { buildPasswordResetEmail, buildSignupOtpEmail } from "./authEmailTemplates.js"
import type { PendingSignupInput, PendingSignupService } from "./pendingSignupService.js"

export const OTP_RESEND_COOLDOWN_SECONDS = 60
export const OTP_RATE_WINDOW_SECONDS = 60 * 60
export const OTP_MAX_SENDS_PER_EMAIL = 5
export const OTP_MAX_SENDS_PER_IP = 20
const PASSWORD_RESET_NAMESPACE = "auth:password-reset"

export const OTP_CLEANUP_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return 0
end
local challenge = cjson.decode(raw)
if challenge.reservationId ~= ARGV[1] then
  return 0
end
redis.call('DEL', KEYS[1])
return 1
`

export const OTP_REQUEST_SCRIPT = `
local emailCount = tonumber(redis.call('GET', KEYS[1]) or '0')
local ipCount = tonumber(redis.call('GET', KEYS[2]) or '0')
if emailCount >= tonumber(ARGV[1]) or ipCount >= tonumber(ARGV[2]) then
  return 0
end

if ARGV[7] ~= '1' then
  redis.call('SET', KEYS[3], ARGV[4], 'EX', ARGV[5])
end
redis.call('SET', KEYS[4], '1', 'EX', ARGV[6])

local nextEmailCount = redis.call('INCR', KEYS[1])
if nextEmailCount == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[3])
end
local nextIpCount = redis.call('INCR', KEYS[2])
if nextIpCount == 1 then
  redis.call('EXPIRE', KEYS[2], ARGV[3])
end
return 1
`

export const OTP_RESEND_SCRIPT = `
if redis.call('EXISTS', KEYS[4]) == 1 then
  return -2
end

local emailCount = tonumber(redis.call('GET', KEYS[1]) or '0')
local ipCount = tonumber(redis.call('GET', KEYS[2]) or '0')
if emailCount >= tonumber(ARGV[1]) or ipCount >= tonumber(ARGV[2]) then
  return 0
end

if ARGV[7] ~= '1' then
  redis.call('SET', KEYS[3], ARGV[4], 'EX', ARGV[5])
end
redis.call('SET', KEYS[4], '1', 'EX', ARGV[6])

local nextEmailCount = redis.call('INCR', KEYS[1])
if nextEmailCount == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[3])
end
local nextIpCount = redis.call('INCR', KEYS[2])
if nextIpCount == 1 then
  redis.call('EXPIRE', KEYS[2], ARGV[3])
end
return 1
`

/**
 * The read, fixed-length comparison, and this conditional mutation together
 * implement verify-and-consume. The script is the final atomic gate: it only
 * mutates the exact challenge snapshot that was compared by the caller.
 */
export const OTP_VERIFY_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return {-1, 0}
end

local challenge = cjson.decode(raw)
local snapshot = cjson.decode(ARGV[1])
if challenge.reservationId ~= snapshot.reservationId or challenge.createdAt ~= snapshot.createdAt then
  return {-3, 0}
end

local attempts = tonumber(challenge.attempts or 0)
local maxAttempts = tonumber(ARGV[3])
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {-2, attempts}
end

if ARGV[2] == '1' then
  redis.call('DEL', KEYS[1])
  return {1, attempts}
end

attempts = attempts + 1
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {-2, attempts}
end

challenge.attempts = attempts
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then
  redis.call('DEL', KEYS[1])
  return {-1, attempts}
end
redis.call('SET', KEYS[1], cjson.encode(challenge))
redis.call('PEXPIRE', KEYS[1], ttl)
return {0, attempts}
`

export const OTP_VERIFY_SIGNUP_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return {-1, 0, ''}
end

local challenge = cjson.decode(raw)
local snapshot = cjson.decode(ARGV[1])
if challenge.reservationId ~= snapshot.reservationId or challenge.createdAt ~= snapshot.createdAt then
  return {-3, 0, ''}
end

local attempts = tonumber(challenge.attempts or 0)
local maxAttempts = tonumber(ARGV[3])
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {-2, attempts, ''}
end

if ARGV[2] == '1' then
  local pending = redis.call('GET', KEYS[2])
  if not pending then
    redis.call('DEL', KEYS[1])
    return {-4, attempts, ''}
  end
  local pendingRecord = cjson.decode(pending)
  if pendingRecord.reservationId ~= challenge.reservationId then
    redis.call('DEL', KEYS[1])
    return {-4, attempts, ''}
  end
  redis.call('DEL', KEYS[1])
  return {1, attempts, pending}
end

attempts = attempts + 1
if attempts >= maxAttempts then
  redis.call('DEL', KEYS[1])
  return {-2, attempts, ''}
end

challenge.attempts = attempts
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then
  redis.call('DEL', KEYS[1])
  return {-1, attempts, ''}
end
redis.call('SET', KEYS[1], cjson.encode(challenge))
redis.call('PEXPIRE', KEYS[1], ttl)
return {0, attempts, ''}
`

export interface OtpRedisClient {
  eval(
    script: string,
    options: { keys: string[]; arguments: string[] },
  ): Promise<unknown>
}

export type OtpEmailSender = (message: EmailMessage) => Promise<unknown>

export interface OtpServiceDependencies {
  redis?: OtpRedisClient
  sendEmail?: OtpEmailSender
  secret?: string
  randomInt?: (min: number, max: number) => number
  pendingSignup?: PendingSignupService
}

const otpEmailSchema = z.email()

export type OtpErrorKind =
  | "invalid"
  | "expired"
  | "locked"
  | "cooldown"
  | "rate_limited"
  | "invalid_input"

export class OtpError extends Error {
  constructor(readonly kind: OtpErrorKind, message: string) {
    super(message)
    this.name = "OtpError"
  }
}

export function normalizeOtpEmail(email: string): string {
  if (typeof email !== "string") {
    throw new OtpError("invalid_input", "A valid email address is required")
  }
  const normalized = email.trim().toLowerCase()
  if (
    normalized.length === 0
    || normalized.length > 320
    || /[\r\n]/.test(normalized)
    || !otpEmailSchema.safeParse(normalized).success
  ) {
    throw new OtpError("invalid_input", "A valid email address is required")
  }
  return normalized
}

export function buildOtpChallengeKey(email: string): string {
  return `auth:signup-otp:${normalizeOtpEmail(email)}`
}

export function buildPasswordResetOtpKey(email: string): string {
  return `${PASSWORD_RESET_NAMESPACE}-otp:${normalizeOtpEmail(email)}`
}

function buildResendCooldownKey(email: string): string {
  return `auth:signup-resend:${normalizeOtpEmail(email)}`
}

function buildEmailRateKey(email: string): string {
  return `auth:signup-send-email:${normalizeOtpEmail(email)}`
}

function buildIpRateKey(ip: string): string {
  const normalized = ip.trim()
  if (normalized.length === 0 || normalized.length > 255 || /[\r\n]/.test(normalized)) {
    throw new OtpError("invalid_input", "A valid IP address is required")
  }
  const digest = createHash("sha256").update(normalized, "utf8").digest("hex")
  return `auth:signup-send-ip:${digest}`
}

function computeOtpDigestBuffer(code: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(code, "utf8").digest()
}

export function computeOtpDigest(code: string, secret = env.AUTH_OTP_SECRET): string {
  return computeOtpDigestBuffer(code, secret).toString("hex")
}

function generateOtp(randomInt: (min: number, max: number) => number): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0")
}

function createChallenge(code: string, secret: string): string {
  return JSON.stringify({
    digest: computeOtpDigest(code, secret),
    attempts: 0,
    createdAt: Date.now(),
    reservationId: randomUUID(),
  })
}

function parseRedisResult(result: unknown): number {
  if (Array.isArray(result)) {
    const value = Number(result[0])
    return Number.isInteger(value) ? value : NaN
  }
  const value = Number(result)
  return Number.isInteger(value) ? value : NaN
}

function parseChallenge(raw: string): {
  digest: string
  attempts: number
  createdAt: number
  reservationId: string
} {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== "object"
      || parsed === null
      || !("digest" in parsed)
      || typeof parsed.digest !== "string"
      || !("attempts" in parsed)
      || typeof parsed.attempts !== "number"
      || !("createdAt" in parsed)
      || typeof parsed.createdAt !== "number"
      || !("reservationId" in parsed)
      || typeof parsed.reservationId !== "string"
    ) {
      throw new Error("invalid challenge")
    }
    return {
      digest: parsed.digest,
      attempts: parsed.attempts,
      createdAt: parsed.createdAt,
      reservationId: parsed.reservationId,
    }
  } catch {
    throw new OtpError("expired", "Invalid or expired verification code")
  }
}

function assertCodeFormat(code: string): void {
  if (!/^\d{6}$/.test(code)) {
    throw new OtpError("invalid_input", "A six-digit verification code is required")
  }
}

function assertRedisResult(result: unknown): number {
  const value = parseRedisResult(result)
  if (!Number.isInteger(value)) {
    throw new Error("Redis OTP operation returned an invalid result")
  }
  return value
}

export function createOtpService(dependencies: OtpServiceDependencies = {}) {
  const redis = dependencies.redis ?? redisClient
  const emailSender = dependencies.sendEmail ?? sendEmail
  const secret = dependencies.secret ?? env.AUTH_OTP_SECRET
  const randomInt = dependencies.randomInt ?? nodeRandomInt
  const pendingSignup = dependencies.pendingSignup

  async function reserveChallenge(
    script: string,
    email: string,
    ip: string,
    challenge: string,
    reservationOnly = false,
  ): Promise<void> {
    const result = assertRedisResult(await redis.eval(script, {
      keys: [
        buildEmailRateKey(email),
        buildIpRateKey(ip),
        buildOtpChallengeKey(email),
        buildResendCooldownKey(email),
      ],
      arguments: [
        String(OTP_MAX_SENDS_PER_EMAIL),
        String(OTP_MAX_SENDS_PER_IP),
        String(OTP_RATE_WINDOW_SECONDS),
        challenge,
        String(OTP_TTL_SECONDS),
        String(OTP_RESEND_COOLDOWN_SECONDS),
        reservationOnly ? "1" : "0",
      ],
    }))

    if (result === -2) {
      throw new OtpError("cooldown", "Please wait before requesting another verification code")
    }
    if (result === 0) {
      throw new OtpError("rate_limited", "Too many verification code requests")
    }
    if (result !== 1) {
      throw new Error("Redis OTP reservation failed")
    }
  }

  async function cleanupFailedDelivery(email: string, challenge: string): Promise<void> {
    const parsedChallenge: unknown = JSON.parse(challenge)
    if (
      typeof parsedChallenge !== "object"
      || parsedChallenge === null
      || !("reservationId" in parsedChallenge)
      || typeof parsedChallenge.reservationId !== "string"
    ) {
      throw new Error("Invalid OTP challenge reservation")
    }

    const result = assertRedisResult(await redis.eval(OTP_CLEANUP_SCRIPT, {
      keys: [buildOtpChallengeKey(email), buildResendCooldownKey(email)],
      arguments: [parsedChallenge.reservationId],
    }))
    if (result !== 0 && result !== 1) {
      throw new Error("Redis OTP cleanup returned an invalid result")
    }
    if (result === 1 && pendingSignup !== undefined) {
      await pendingSignup.deleteIfReservationMatches(email, parsedChallenge.reservationId)
    }
  }

  async function sendReservedChallenge(
    email: string,
    challenge: string,
    code: string,
  ): Promise<void> {
    try {
      await emailSender({
        to: email,
        ...buildSignupOtpEmail(code),
      })
    } catch (deliveryError) {
      try {
        await cleanupFailedDelivery(email, challenge)
      } catch (cleanupError) {
        throw new AggregateError(
          [deliveryError, cleanupError],
          "OTP delivery failed and challenge cleanup failed",
        )
      }
      throw deliveryError
    }
  }

  async function requestSignupOtp(email: string, ip: string, pendingInput?: PendingSignupInput): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    const code = generateOtp(randomInt)
    const challenge = createChallenge(code, secret)

    await reserveChallenge(OTP_REQUEST_SCRIPT, normalizedEmail, ip, challenge)
    if (pendingInput !== undefined) {
      if (pendingSignup === undefined) throw new Error("Pending signup service is unavailable")
      const reservationId = (JSON.parse(challenge) as { reservationId: string }).reservationId
      try {
        const stored = await pendingSignup.storeIfChallengeMatches(
          { ...pendingInput, email: normalizedEmail },
          reservationId,
          buildOtpChallengeKey(normalizedEmail),
        )
        if (!stored) throw new Error("Pending signup storage failed")
      } catch (error) {
        await cleanupFailedDelivery(normalizedEmail, challenge)
        throw error
      }
    }
    await sendReservedChallenge(normalizedEmail, challenge, code)
  }

  async function reserveSignupRequest(email: string, ip: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    await reserveChallenge(OTP_REQUEST_SCRIPT, normalizedEmail, ip, "", true)
  }

  async function resendSignupOtp(email: string, ip: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    const code = generateOtp(randomInt)
    const challenge = createChallenge(code, secret)

    await reserveChallenge(
      OTP_RESEND_SCRIPT,
      normalizedEmail,
      ip,
      challenge,
    )
    if (pendingSignup !== undefined) {
      const current = await pendingSignup.get(normalizedEmail)
      if (current === null) {
        await cleanupFailedDelivery(normalizedEmail, challenge)
        throw new Error("Pending signup is unavailable")
      }
      if (current !== null) {
        const reservationId = (JSON.parse(challenge) as { reservationId: string }).reservationId
        const rebound = await pendingSignup.rebindReservation(
          normalizedEmail,
          current.reservationId,
          reservationId,
          buildOtpChallengeKey(normalizedEmail),
        )
        if (!rebound) {
          await cleanupFailedDelivery(normalizedEmail, challenge)
          await pendingSignup.deleteIfReservationMatches(normalizedEmail, current.reservationId)
          throw new Error("Pending signup rebind failed")
        }
      }
    }
    await sendReservedChallenge(normalizedEmail, challenge, code)
  }

  async function reserveSignupResend(email: string, ip: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    await reserveChallenge(OTP_RESEND_SCRIPT, normalizedEmail, ip, "", true)
  }

  async function verifySignupOtp(email: string, code: string): Promise<string> {
    const normalizedEmail = normalizeOtpEmail(email)
    assertCodeFormat(code)

    const challengeKey = buildOtpChallengeKey(normalizedEmail)
    const rawChallenge = await redis.eval(OTP_READ_SCRIPT, {
      keys: [challengeKey],
      arguments: [],
    })
    if (typeof rawChallenge !== "string") {
      throw new OtpError("expired", "Invalid or expired verification code")
    }

    const challenge = parseChallenge(rawChallenge)
    const candidateDigest = computeOtpDigestBuffer(code, secret)
    const storedDigest = Buffer.from(challenge.digest, "hex")
    const comparableStoredDigest = storedDigest.length === candidateDigest.length
      ? storedDigest
      : Buffer.alloc(candidateDigest.length)
    const matches = storedDigest.length === candidateDigest.length
      && timingSafeEqual(comparableStoredDigest, candidateDigest)

    const verifyScript = pendingSignup === undefined ? OTP_VERIFY_SCRIPT : OTP_VERIFY_SIGNUP_SCRIPT
    const result = parseRedisResult(await redis.eval(verifyScript, {
      keys: pendingSignup === undefined ? [challengeKey] : [challengeKey, `auth:signup-pending:${normalizedEmail}`],
      arguments: [
        rawChallenge,
        matches ? "1" : "0",
        String(OTP_MAX_ATTEMPTS),
      ],
    }))

    if (result === 1) return challenge.reservationId
    if (result === -4) throw new OtpError("expired", "Invalid or expired verification code")
    if (result === -2) {
      throw new OtpError("locked", "Too many invalid verification attempts")
    }
    if (result === -1) {
      throw new OtpError("expired", "Invalid or expired verification code")
    }
    throw new OtpError("invalid", "Invalid verification code")
  }

  async function requestPasswordResetOtp(email: string, ip: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    const code = generateOtp(randomInt)
    const challenge = createChallenge(code, secret)

    const result = assertRedisResult(await redis.eval(OTP_RESEND_SCRIPT, {
      keys: [
        `auth:password-reset-send-email:${normalizedEmail}`,
        `auth:password-reset-send-ip:${createHash("sha256").update(ip.trim(), "utf8").digest("hex")}`,
        buildPasswordResetOtpKey(normalizedEmail),
        `auth:password-reset-resend:${normalizedEmail}`,
      ],
      arguments: [String(OTP_MAX_SENDS_PER_EMAIL), String(OTP_MAX_SENDS_PER_IP), String(OTP_RATE_WINDOW_SECONDS), challenge, String(OTP_TTL_SECONDS), String(OTP_RESEND_COOLDOWN_SECONDS), "0"],
    }))
    if (result === -2) throw new OtpError("cooldown", "Please wait before requesting another password reset code")
    if (result === 0) throw new OtpError("rate_limited", "Too many password reset requests")
    try {
      await emailSender({ to: normalizedEmail, ...buildPasswordResetEmail(code) })
    } catch (error) {
      const parsed = JSON.parse(challenge) as { reservationId: string }
      await redis.eval(OTP_CLEANUP_SCRIPT, {
        keys: [buildPasswordResetOtpKey(normalizedEmail), `auth:password-reset-resend:${normalizedEmail}`],
        arguments: [parsed.reservationId],
      })
      throw error
    }
  }

  async function reservePasswordResetRequest(email: string, ip: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    const result = assertRedisResult(await redis.eval(OTP_RESEND_SCRIPT, {
      keys: [
        `auth:password-reset-send-email:${normalizedEmail}`,
        `auth:password-reset-send-ip:${createHash("sha256").update(ip.trim(), "utf8").digest("hex")}`,
        buildPasswordResetOtpKey(normalizedEmail),
        `auth:password-reset-resend:${normalizedEmail}`,
      ],
      arguments: [String(OTP_MAX_SENDS_PER_EMAIL), String(OTP_MAX_SENDS_PER_IP), String(OTP_RATE_WINDOW_SECONDS), "", String(OTP_TTL_SECONDS), String(OTP_RESEND_COOLDOWN_SECONDS), "1"],
    }))
    if (result === -2) throw new OtpError("cooldown", "Please wait before requesting another password reset code")
    if (result === 0) throw new OtpError("rate_limited", "Too many password reset requests")
  }

  async function verifyPasswordResetOtp(email: string, code: string): Promise<void> {
    const normalizedEmail = normalizeOtpEmail(email)
    assertCodeFormat(code)
    const key = buildPasswordResetOtpKey(normalizedEmail)
    const rawChallenge = await redis.eval(OTP_READ_SCRIPT, { keys: [key], arguments: [] })
    if (typeof rawChallenge !== "string") throw new OtpError("expired", "Invalid or expired password reset code")
    const challenge = parseChallenge(rawChallenge)
    const candidateDigest = computeOtpDigestBuffer(code, secret)
    const storedDigest = Buffer.from(challenge.digest, "hex")
    const matches = storedDigest.length === candidateDigest.length && timingSafeEqual(storedDigest, candidateDigest)
    const result = assertRedisResult(await redis.eval(OTP_VERIFY_SCRIPT, {
      keys: [key],
      arguments: [rawChallenge, matches ? "1" : "0", String(OTP_MAX_ATTEMPTS)],
    }))
    if (result === 1) return
    if (result === -2) throw new OtpError("locked", "Too many invalid password reset attempts")
    throw new OtpError("invalid", "Invalid or expired password reset code")
  }

  return {
    requestSignupOtp,
    reserveSignupRequest,
    verifySignupOtp,
    resendSignupOtp,
    reserveSignupResend,
    requestPasswordResetOtp,
    reservePasswordResetRequest,
    verifyPasswordResetOtp,
  }
}

export const OTP_READ_SCRIPT = `
return redis.call('GET', KEYS[1])
`

const defaultOtpService = createOtpService()

export const requestSignupOtp = defaultOtpService.requestSignupOtp
export const reserveSignupRequest = defaultOtpService.reserveSignupRequest
export const verifySignupOtp = defaultOtpService.verifySignupOtp
export const resendSignupOtp = defaultOtpService.resendSignupOtp
export const reserveSignupResend = defaultOtpService.reserveSignupResend
export const requestPasswordResetOtp = defaultOtpService.requestPasswordResetOtp
export const reservePasswordResetRequest = defaultOtpService.reservePasswordResetRequest
export const verifyPasswordResetOtp = defaultOtpService.verifyPasswordResetOtp
