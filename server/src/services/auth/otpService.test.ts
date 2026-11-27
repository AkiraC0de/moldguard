import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { test } from "node:test"
import type { EmailMessage } from "../gmailService.js"
import { OTP_MAX_ATTEMPTS, OTP_TTL_SECONDS } from "../../config/auth.js"
import {
  OTP_MAX_SENDS_PER_EMAIL,
  OTP_MAX_SENDS_PER_IP,
  OTP_RATE_WINDOW_SECONDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_REQUEST_SCRIPT,
  OTP_RESEND_SCRIPT,
  OTP_READ_SCRIPT,
  OTP_VERIFY_SCRIPT,
  OtpError,
  buildOtpChallengeKey,
  computeOtpDigest,
  createOtpService,
  type OtpRedisClient,
} from "./otpService.js"

const TEST_SECRET = "otp-test-secret-that-is-long-enough"

type StoredValue = {
  value: string
  expiresAt: number | null
}

class FakeRedis implements OtpRedisClient {
  private readonly values = new Map<string, StoredValue>()
  private now = Date.now()

  advance(seconds: number): void {
    this.now += seconds * 1000
  }

  read(key: string): string | null {
    return this.get(key)
  }

  async eval(script: string, options: { keys?: string[]; arguments?: string[] }): Promise<unknown> {
    const keys = options.keys ?? []
    const args = options.arguments ?? []

    if (script === OTP_REQUEST_SCRIPT) {
      return this.reserveRequest(keys, args)
    }
    if (script === OTP_RESEND_SCRIPT) {
      return this.reserveResend(keys, args)
    }
    if (script === OTP_VERIFY_SCRIPT) {
      return this.verify(keys, args)
    }
    if (script === OTP_READ_SCRIPT) {
      return this.get(keys[0])
    }

    throw new Error("Unexpected Redis script in test")
  }

  private get(key: string): string | null {
    const stored = this.values.get(key)
    if (stored === undefined) return null
    if (stored.expiresAt !== null && stored.expiresAt <= this.now) {
      this.values.delete(key)
      return null
    }
    return stored.value
  }

  private set(key: string, value: string, ttlSeconds: number): void {
    this.values.set(key, {
      value,
      expiresAt: this.now + ttlSeconds * 1000,
    })
  }

  private delete(key: string): void {
    this.values.delete(key)
  }

  private increment(key: string, windowSeconds: number): void {
    const previous = Number(this.get(key) ?? "0")
    const existing = this.values.get(key)
    this.values.set(key, {
      value: String(previous + 1),
      expiresAt: existing?.expiresAt ?? this.now + windowSeconds * 1000,
    })
  }

  private rateExceeded(emailRateKey: string, ipRateKey: string, emailLimit: number, ipLimit: number): boolean {
    return Number(this.get(emailRateKey) ?? "0") >= emailLimit
      || Number(this.get(ipRateKey) ?? "0") >= ipLimit
  }

  private reserveRequest(keys: string[], args: string[]): number {
    const [emailRateKey, ipRateKey, challengeKey, cooldownKey] = keys
    const [emailLimit, ipLimit, windowSeconds, challenge, challengeTtl, cooldownTtl] = args.map(Number)

    if (this.rateExceeded(emailRateKey, ipRateKey, emailLimit, ipLimit)) return 0

    this.set(challengeKey, args[3], challengeTtl)
    this.set(cooldownKey, "1", cooldownTtl)
    this.increment(emailRateKey, windowSeconds)
    this.increment(ipRateKey, windowSeconds)
    return 1
  }

  private reserveResend(keys: string[], args: string[]): number {
    const [emailRateKey, ipRateKey, challengeKey, cooldownKey] = keys
    const [emailLimit, ipLimit, windowSeconds, challengeTtl, cooldownTtl] = [
      Number(args[0]),
      Number(args[1]),
      Number(args[2]),
      Number(args[4]),
      Number(args[5]),
    ]

    if (this.get(cooldownKey) !== null) return -2
    if (this.rateExceeded(emailRateKey, ipRateKey, emailLimit, ipLimit)) return 0

    this.set(challengeKey, args[3], challengeTtl)
    this.set(cooldownKey, "1", cooldownTtl)
    this.increment(emailRateKey, windowSeconds)
    this.increment(ipRateKey, windowSeconds)
    return 1
  }

  private verify(keys: string[], args: string[]): [number, string, number] {
    const challengeKey = keys[0]
    const raw = this.get(challengeKey)
    if (raw === null) return [-1, "", 0]

    const challenge = JSON.parse(raw) as { digest: string; attempts: number; createdAt?: number }
    const snapshot = JSON.parse(args[1]) as { digest: string; createdAt?: number }
    if (challenge.digest !== snapshot.digest || challenge.createdAt !== snapshot.createdAt) {
      return [-3, "", 0]
    }
    if (challenge.attempts >= Number(args[3])) {
      this.delete(challengeKey)
      return [-2, challenge.digest, challenge.attempts]
    }

    if (args[2] === "1" && args[0] === challenge.digest) {
      this.delete(challengeKey)
      return [1, challenge.digest, challenge.attempts]
    }

    const attempts = challenge.attempts + 1
    if (attempts >= Number(args[3])) {
      this.delete(challengeKey)
      return [-2, challenge.digest, attempts]
    }

    const expiresAt = this.values.get(challengeKey)?.expiresAt
    this.values.set(challengeKey, {
      value: JSON.stringify({ ...challenge, attempts }),
      expiresAt: expiresAt ?? this.now,
    })
    return [0, challenge.digest, attempts]
  }
}

function createFixture(codes: number[] = [123456, 654321]) {
  const redis = new FakeRedis()
  const emails: EmailMessage[] = []
  const service = createOtpService({
    redis,
    secret: TEST_SECRET,
    randomInt: () => {
      const next = codes.shift()
      if (next === undefined) throw new Error("test code sequence exhausted")
      return next
    },
    sendEmail: async message => {
      emails.push(message)
    },
  })

  return { emails, redis, service }
}

test("accepts a valid signup code once and stores only its HMAC digest", async () => {
  const { emails, redis, service } = createFixture()
  const email = " Person@Example.com "

  await service.requestSignupOtp(email, "203.0.113.10")

  assert.equal(emails.length, 1)
  assert.equal(emails[0].to, "person@example.com")
  assert.equal(emails[0].html, undefined)
  assert.match(emails[0].text ?? "", /\b\d{6}\b/)
  assert.equal((emails[0].text ?? "").includes("<"), false)

  const rawChallenge = redis.read(buildOtpChallengeKey("person@example.com"))
  assert.notEqual(rawChallenge, null)
  assert.equal(rawChallenge!.includes("123456"), false)
  assert.deepEqual(JSON.parse(rawChallenge!), {
    digest: computeOtpDigest("123456", TEST_SECRET),
    attempts: 0,
    createdAt: JSON.parse(rawChallenge!).createdAt,
  })

  await service.verifySignupOtp(email, "123456")
  await assert.rejects(
    service.verifySignupOtp(email, "123456"),
    error => error instanceof OtpError && error.kind === "expired",
  )
})

test("increments wrong-code attempts and locks after the fifth failure", async () => {
  const { redis, service } = createFixture()
  const email = "wrong-code@example.com"

  await service.requestSignupOtp(email, "203.0.113.11")

  for (let attempt = 1; attempt < OTP_MAX_ATTEMPTS; attempt += 1) {
    await assert.rejects(
      service.verifySignupOtp(email, "654321"),
      error => error instanceof OtpError && error.kind === "invalid",
    )
    const raw = redis.read(buildOtpChallengeKey(email))
    assert.notEqual(raw, null)
    assert.equal(JSON.parse(raw!).attempts, attempt)
  }

  await assert.rejects(
    service.verifySignupOtp(email, "654321"),
    error => error instanceof OtpError && error.kind === "locked",
  )
  assert.equal(redis.read(buildOtpChallengeKey(email)), null)
})

test("rejects an expired challenge", async () => {
  const { redis, service } = createFixture()
  const email = "expired@example.com"

  await service.requestSignupOtp(email, "203.0.113.12")
  redis.advance(OTP_TTL_SECONDS)

  await assert.rejects(
    service.verifySignupOtp(email, "123456"),
    error => error instanceof OtpError && error.kind === "expired",
  )
})

test("preserves the original challenge expiry while counting failures", async () => {
  const { redis, service } = createFixture()
  const email = "expiry-after-failure@example.com"

  await service.requestSignupOtp(email, "203.0.113.17")
  redis.advance(OTP_TTL_SECONDS - 1)
  await assert.rejects(
    service.verifySignupOtp(email, "654321"),
    error => error instanceof OtpError && error.kind === "invalid",
  )
  redis.advance(1)

  await assert.rejects(
    service.verifySignupOtp(email, "123456"),
    error => error instanceof OtpError && error.kind === "expired",
  )
})

test("enforces resend cooldown and rotates the digest after cooldown", async () => {
  const { emails, redis, service } = createFixture([123456, 654321, 654322])
  const email = "resend@example.com"
  await service.requestSignupOtp(email, "203.0.113.13")
  await assert.rejects(
    service.resendSignupOtp(email, "203.0.113.13"),
    error => error instanceof OtpError && error.kind === "cooldown",
  )

  redis.advance(OTP_RESEND_COOLDOWN_SECONDS)
  await service.resendSignupOtp(email, "203.0.113.13")

  assert.equal(emails.length, 2)
  assert.match(emails[1].text ?? "", /\b\d{6}\b/)
  const rawChallenge = redis.read(buildOtpChallengeKey(email))
  assert.notEqual(rawChallenge, null)
  assert.equal(JSON.parse(rawChallenge!).digest, computeOtpDigest("654322", TEST_SECRET))
})

test("uses HMAC-SHA256 for fixed-length OTP digests", () => {
  const code = "123456"
  const expected = createHmac("sha256", TEST_SECRET).update(code, "utf8").digest("hex")

  assert.equal(computeOtpDigest(code, TEST_SECRET), expected)
  assert.equal(computeOtpDigest(code, TEST_SECRET).length, 64)
  assert.notEqual(computeOtpDigest(code, TEST_SECRET), computeOtpDigest("654321", TEST_SECRET))
  assert.notEqual(computeOtpDigest(code, TEST_SECRET), computeOtpDigest(code, `${TEST_SECRET}-other`))
})

test("atomically allows only one concurrent verification to consume a code", async () => {
  const { service } = createFixture()
  const email = "concurrent@example.com"

  await service.requestSignupOtp(email, "203.0.113.14")
  const results = await Promise.allSettled([
    service.verifySignupOtp(email, "123456"),
    service.verifySignupOtp(email, "123456"),
  ])

  assert.equal(results.filter(result => result.status === "fulfilled").length, 1)
  assert.equal(results.filter(result => result.status === "rejected").length, 1)
})

test("does not discard a concurrent wrong-code attempt", async () => {
  const { redis, service } = createFixture()
  const email = "concurrent-wrong@example.com"

  await service.requestSignupOtp(email, "203.0.113.18")
  const results = await Promise.allSettled([
    service.verifySignupOtp(email, "654321"),
    service.verifySignupOtp(email, "654321"),
  ])

  assert.equal(results.filter(result => result.status === "rejected").length, 2)
  const rawChallenge = redis.read(buildOtpChallengeKey(email))
  assert.notEqual(rawChallenge, null)
  assert.equal(JSON.parse(rawChallenge!).attempts, 2)
})

test("applies atomic send limits across repeated requests", async () => {
  const { emails, service } = createFixture([123456, 123457, 123458, 123459, 123460, 123461])
  const email = "limited@example.com"

  for (let count = 0; count < OTP_MAX_SENDS_PER_EMAIL; count += 1) {
    await service.requestSignupOtp(email, "203.0.113.15")
  }

  await assert.rejects(
    service.requestSignupOtp(email, "203.0.113.15"),
    error => error instanceof OtpError && error.kind === "rate_limited",
  )
  assert.equal(emails.length, OTP_MAX_SENDS_PER_EMAIL)
  assert.equal(OTP_MAX_SENDS_PER_IP >= OTP_MAX_SENDS_PER_EMAIL, true)
})

test("sends a plain-text email without logging the OTP", async () => {
  const { emails, service } = createFixture()
  const output: string[] = []
  const originalLog = console.log
  console.log = (...args: unknown[]) => {
    output.push(args.map(String).join(" "))
  }

  try {
    await service.requestSignupOtp("no-log@example.com", "203.0.113.16")
  } finally {
    console.log = originalLog
  }

  assert.equal(emails[0].html, undefined)
  assert.match(emails[0].text ?? "", /verification code/)
  assert.equal(output.length, 0)
})
