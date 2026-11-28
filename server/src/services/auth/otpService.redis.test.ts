import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test } from "node:test"
import { createClient } from "redis"
import {
  buildOtpChallengeKey,
  createOtpService,
  type OtpRedisClient,
} from "./otpService.js"

const TEST_SECRET = "otp-live-redis-test-secret-that-is-long-enough"
const configuredRedisUrl = process.env.OTP_TEST_REDIS_URL ?? process.env.REDIS_URL

function getLocalRedisUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== "redis:" && url.protocol !== "rediss:") return null
    if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return null
    return url.toString()
  } catch {
    return null
  }
}

function buildIpRateKey(ip: string): string {
  const digest = createHash("sha256").update(ip, "utf8").digest("hex")
  return `auth:signup-send-ip:${digest}`
}

const localRedisUrl = getLocalRedisUrl(configuredRedisUrl)

test("executes OTP Lua scripts against local Redis", async testContext => {
  if (localRedisUrl === null) {
    testContext.skip("blocked: set OTP_TEST_REDIS_URL to a local Redis URL to run live Lua verification")
    return
  }

  const client = createClient({ url: localRedisUrl })
  try {
    await client.connect()
  } catch {
    client.destroy()
    testContext.skip("blocked: the configured local Redis URL is not reachable")
    return
  }

  const redis: OtpRedisClient = {
    eval: (script, options) => client.eval(script, options),
  }
  const email = `otp-live-${randomUUID()}@example.com`
  const ip = "198.51.100.24"
  const failedEmail = `otp-live-failed-${randomUUID()}@example.com`
  const existingEmail = `otp-live-existing-${randomUUID()}@example.com`
  const redisKeys = [
    buildOtpChallengeKey(email),
    `auth:signup-resend:${email}`,
    `auth:signup-send-email:${email}`,
    buildOtpChallengeKey(failedEmail),
    `auth:signup-resend:${failedEmail}`,
    `auth:signup-send-email:${failedEmail}`,
    buildOtpChallengeKey(existingEmail),
    `auth:signup-resend:${existingEmail}`,
    `auth:signup-send-email:${existingEmail}`,
    `auth:signup-send-ip:${createHash("sha256").update("198.51.100.25", "utf8").digest("hex")}`,
    buildIpRateKey(ip),
  ]

  try {
    const emails: string[] = []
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
    assert.equal(await client.get(`auth:signup-resend:${failedEmail}`), null)
    assert.equal(await client.get(`auth:signup-send-email:${failedEmail}`), "1")

    await service.reserveSignupRequest(existingEmail, "198.51.100.25")
    assert.equal(await client.get(buildOtpChallengeKey(existingEmail)), null)
    assert.equal(await client.get(`auth:signup-resend:${existingEmail}`), "1")
  } finally {
    await client.del(redisKeys)
    await client.quit()
  }
})
