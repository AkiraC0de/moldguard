import { z } from "zod"
import { OTP_TTL_SECONDS } from "../../config/auth.js"
import { redisClient } from "../../lib/redis.js"

export const PENDING_SIGNUP_TTL_SECONDS = OTP_TTL_SECONDS
export const PENDING_SIGNUP_STORE_SCRIPT = `
local challenge = redis.call('GET', KEYS[1])
if not challenge then
  return 0
end
local challengeRecord = cjson.decode(challenge)
if challengeRecord.reservationId ~= ARGV[1] then
  return 0
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then
  return 0
end
local record = cjson.decode(ARGV[2])
record.reservationId = ARGV[1]
redis.call('SET', KEYS[2], cjson.encode(record), 'PX', ttl)
return 1
`
export const PENDING_SIGNUP_DELETE_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return 0
end
local record = cjson.decode(raw)
if record.reservationId ~= ARGV[1] then
  return 0
end
redis.call('DEL', KEYS[1])
return 1
`
export const PENDING_SIGNUP_REBIND_SCRIPT = `
local challenge = redis.call('GET', KEYS[1])
if not challenge then
  return 0
end
local challengeRecord = cjson.decode(challenge)
if challengeRecord.reservationId ~= ARGV[2] then
  return 0
end
local raw = redis.call('GET', KEYS[2])
if not raw then
  return 0
end
local record = cjson.decode(raw)
if record.reservationId ~= ARGV[1] then
  return 0
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl <= 0 then
  return 0
end
record.reservationId = ARGV[2]
redis.call('SET', KEYS[2], cjson.encode(record), 'PX', ttl)
return 1
`

const emailSchema = z.email()

export interface PendingSignupRecord {
  email: string
  displayName: string
  passwordHash: string
  reservationId: string
}

export interface PendingSignupInput {
  email: string
  displayName: string
  passwordHash: string
}

export interface PendingSignupRedis {
  set(key: string, value: string, options: { EX: number }): Promise<unknown>
  get(key: string): Promise<string | null>
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>
}

export interface PendingSignupService {
  store(input: PendingSignupInput, reservationId: string): Promise<void>
  storeIfChallengeMatches(input: PendingSignupInput, reservationId: string, challengeKey: string): Promise<boolean>
  get(email: string): Promise<PendingSignupRecord | null>
  deleteIfReservationMatches(email: string, reservationId: string): Promise<boolean>
  rebindReservation(email: string, previousReservationId: string, reservationId: string, challengeKey: string): Promise<boolean>
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase()
  if (normalized.length > 320 || !emailSchema.safeParse(normalized).success) {
    throw new Error("Invalid pending signup email")
  }
  return normalized
}

export function buildPendingSignupKey(email: string): string {
  return `auth:signup-pending:${normalizeEmail(email)}`
}

function parseRecord(raw: string, email: string): PendingSignupRecord | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== "object"
      || parsed === null
      || !("email" in parsed)
      || typeof parsed.email !== "string"
      || normalizeEmail(parsed.email) !== email
      || !("displayName" in parsed)
      || typeof parsed.displayName !== "string"
      || parsed.displayName.trim().length === 0
      || parsed.displayName.trim().length > 100
      || !("passwordHash" in parsed)
      || typeof parsed.passwordHash !== "string"
      || !parsed.passwordHash.startsWith("$argon2id$")
      || !("reservationId" in parsed)
      || typeof parsed.reservationId !== "string"
      || parsed.reservationId.length === 0
    ) {
      return null
    }

    return {
      email,
      displayName: parsed.displayName,
      passwordHash: parsed.passwordHash,
      reservationId: parsed.reservationId,
    }
  } catch {
    return null
  }
}

export function createPendingSignupService(
  dependencies: { redis?: PendingSignupRedis } = {},
): PendingSignupService {
  const redis = dependencies.redis ?? (redisClient as unknown as PendingSignupRedis)

  async function store(input: PendingSignupInput, reservationId: string): Promise<void> {
    const email = normalizeEmail(input.email)
    const displayName = input.displayName.trim()
    if (displayName.length === 0 || displayName.length > 100) {
      throw new Error("Invalid pending signup display name")
    }
    if (!input.passwordHash.startsWith("$argon2id$")) {
      throw new Error("Invalid pending signup password hash")
    }
    if (reservationId.length === 0) {
      throw new Error("Invalid pending signup reservation")
    }

    const record: PendingSignupRecord = {
      email,
      displayName,
      passwordHash: input.passwordHash,
      reservationId,
    }
    await redis.set(buildPendingSignupKey(email), JSON.stringify(record), {
      EX: PENDING_SIGNUP_TTL_SECONDS,
    })
  }

  async function storeIfChallengeMatches(
    input: PendingSignupInput,
    reservationId: string,
    challengeKey: string,
  ): Promise<boolean> {
    const email = normalizeEmail(input.email)
    const displayName = input.displayName.trim()
    if (displayName.length === 0 || displayName.length > 100) {
      throw new Error("Invalid pending signup display name")
    }
    if (!input.passwordHash.startsWith("$argon2id$")) {
      throw new Error("Invalid pending signup password hash")
    }
    if (reservationId.length === 0) {
      throw new Error("Invalid pending signup reservation")
    }

    const record: PendingSignupRecord = {
      email,
      displayName,
      passwordHash: input.passwordHash,
      reservationId,
    }
    const result = Number(await redis.eval(PENDING_SIGNUP_STORE_SCRIPT, {
      keys: [challengeKey, buildPendingSignupKey(email)],
      arguments: [reservationId, JSON.stringify(record)],
    }))
    if (result !== 0 && result !== 1) throw new Error("Pending signup storage returned an invalid result")
    return result === 1
  }

  async function get(email: string): Promise<PendingSignupRecord | null> {
    const normalizedEmail = normalizeEmail(email)
    const raw = await redis.get(buildPendingSignupKey(normalizedEmail))
    return raw === null ? null : parseRecord(raw, normalizedEmail)
  }


  async function deleteIfReservationMatches(email: string, reservationId: string): Promise<boolean> {
    const result = Number(await redis.eval(PENDING_SIGNUP_DELETE_SCRIPT, {
      keys: [buildPendingSignupKey(email)],
      arguments: [reservationId],
    }))
    if (result !== 0 && result !== 1) throw new Error("Pending signup cleanup returned an invalid result")
    return result === 1
  }

  async function rebindReservation(
    email: string,
    previousReservationId: string,
    reservationId: string,
    challengeKey: string,
  ): Promise<boolean> {
    const result = Number(await redis.eval(PENDING_SIGNUP_REBIND_SCRIPT, {
      keys: [challengeKey, buildPendingSignupKey(email)],
      arguments: [previousReservationId, reservationId],
    }))
    if (result !== 0 && result !== 1) throw new Error("Pending signup rebind returned an invalid result")
    return result === 1
  }

  return { store, storeIfChallengeMatches, get, deleteIfReservationMatches, rebindReservation }
}

export const pendingSignupService = createPendingSignupService()
