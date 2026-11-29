import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test } from "node:test"
import { createClient } from "redis"
import {
  buildOtpChallengeKey,
  createOtpService,
  type OtpRedisClient,
} from "./otpService.js"
import {
  buildPendingSignupKey,
  createPendingSignupService,
  type PendingSignupRedis,
} from "./pendingSignupService.js"

const TEST_SECRET = "otp-live-redis-test-secret-that-is-long-enough"
const configuredRedisUrl = process.env.TEST_REDIS_URL

function getTestRedisUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== "redis:" && url.protocol !== "rediss:") return null
    return url.toString()
  } catch {
    return null
  }
}

function buildIpRateKey(ip: string): string {
  const digest = createHash("sha256").update(ip, "utf8").digest("hex")
  return `auth:signup-send-ip:${digest}`
}

const testRedisUrl = getTestRedisUrl(configuredRedisUrl)

test("executes OTP Lua scripts against the dedicated test Redis", async testContext => {
  if (testRedisUrl === null) {
    testContext.skip("blocked: set TEST_REDIS_URL to a dedicated Redis URL to run live Lua verification")
    return
  }

  const client = createClient({ url: testRedisUrl })
  await client.connect()

  const redis: OtpRedisClient = {
    eval: (script, options) => client.eval(script, options),
  }
  const email = `otp-live-${randomUUID()}@example.com`
  const ip = "198.51.100.24"
  const failedEmail = `otp-live-failed-${randomUUID()}@example.com`
  const existingEmail = `otp-live-existing-${randomUUID()}@example.com`
  const pendingEmail = `otp-live-pending-${randomUUID()}@example.com`
  const redisKeys = [
    buildOtpChallengeKey(email),
    `auth:signup-resend:${email}`,
    `auth:signup-send-email:${email}`,
    buildOtpChallengeKey(failedEmail),
    `auth:signup-resend:${failedEmail}`,
    `auth:signup-send-email:${failedEmail}`,
    buildOtpChallengeKey(existingEmail),
    buildPendingSignupKey(pendingEmail),
    `auth:signup-resend:${existingEmail}`,
    `auth:signup-send-email:${existingEmail}`,
    `auth:signup-send-ip:${createHash("sha256").update("198.51.100.25", "utf8").digest("hex")}`,
    buildIpRateKey(ip),
  ]

  try {
    const emails: string[] = []
    const pendingSignupService = createPendingSignupService({
      redis: client as unknown as PendingSignupRedis,
    })
    const service = createOtpService({
      redis,
      secret: TEST_SECRET,
      randomInt: () => 123456,
      sendEmail: async message => {
        emails.push(message.text ?? "")
      },
    })

    await service.requestSignupOtp(email, ip)
    assert.equal(emails.length, 1)
    assert.equal(await client.ttl(buildOtpChallengeKey(email)) > 0, true)

    const verificationResults = await Promise.allSettled([
      service.verifySignupOtp(email, "123456"),
      service.verifySignupOtp(email, "123456"),
    ])
    assert.equal(verificationResults.filter(result => result.status === "fulfilled").length, 1)
    assert.equal(verificationResults.filter(result => result.status === "rejected").length, 1)
    assert.equal(await client.get(buildOtpChallengeKey(email)), null)

    const failedService = createOtpService({
      redis,
      secret: TEST_SECRET,
      randomInt: () => 654321,
      sendEmail: async () => {
        throw new Error("sender unavailable")
      },
    })
    await assert.rejects(
      failedService.requestSignupOtp(failedEmail, ip),
      error => error instanceof Error && error.message === "sender unavailable",
    )
    assert.equal(await client.get(buildOtpChallengeKey(failedEmail)), null)
    assert.equal(await client.get(`auth:signup-resend:${failedEmail}`), "1")
    assert.equal(await client.get(`auth:signup-send-email:${failedEmail}`), "1")

    await service.reserveSignupRequest(existingEmail, "198.51.100.25")
    assert.equal(await client.get(buildOtpChallengeKey(existingEmail)), null)
    assert.equal(await client.get(`auth:signup-resend:${existingEmail}`), "1")

    const pendingService = createOtpService({
      redis,
      pendingSignup: pendingSignupService,
      secret: TEST_SECRET,
      randomInt: () => 123456,
      sendEmail: async message => {
        emails.push(message.text ?? "")
      },
    })
    await pendingService.requestSignupOtp(pendingEmail, ip, {
      email: pendingEmail,
      displayName: "Live Pending",
      passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
    })
    assert.equal(await client.get(buildPendingSignupKey(pendingEmail)) !== null, true)
    const pendingRaw = await client.get(buildPendingSignupKey(pendingEmail))
    assert.equal(pendingRaw?.includes("$argon2id$"), true)
    assert.equal(pendingRaw?.includes("Live Pending"), true)

    const reservationId = await service.verifySignupOtp(pendingEmail, "123456")
    assert.equal(typeof reservationId, "string")
    assert.equal(await pendingSignupService.get(pendingEmail) !== null, true)
    assert.equal(await client.get(buildPendingSignupKey(pendingEmail)) !== null, true)
  } finally {
    await client.del(redisKeys)
    await client.quit()
  }
})
