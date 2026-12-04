import assert from "node:assert/strict"
import { test } from "node:test"
import {
  AUTH_QUOTA_LIMITS,
  SENSOR_RATE_LIMIT,
  createAuthQuotaConsumer,
  sensorRateLimitKey,
  type AuthQuotaIdentity,
  type AuthQuotaRedisClient,
} from "./rateLimiter.js"
import { isSimulatorDeviceId } from "../routes/sensorRoutes.js"

class FakeQuotaRedis implements AuthQuotaRedisClient {
  isOpen = true
  readonly counters = new Map<string, number>()
  failures = 0

  async eval(
    _script: string,
    options: { keys: string[]; arguments: string[] },
  ): Promise<unknown> {
    if (!this.isOpen) throw new Error("closed")
    const limit = Number(options.arguments[0])
    const windowMs = Number(options.arguments[1])
    assert.equal(windowMs, 15 * 60 * 1000)
    const key = options.keys[0]
    const next = (this.counters.get(key) ?? 0) + 1
    this.counters.set(key, next)
    return next <= limit ? 1 : 0
  }
}

const identity: AuthQuotaIdentity = { ip: "203.0.113.9", email: "person@example.com" }

test("signup quota allows the configured email budget then rejects", async () => {
  const redis = new FakeQuotaRedis()
  const consume = createAuthQuotaConsumer(redis)
  const limit = AUTH_QUOTA_LIMITS.signup.email

  for (let attempt = 0; attempt < limit; attempt += 1) {
    assert.equal(await consume("signup", identity), true)
  }
  assert.equal(await consume("signup", identity), false)
})

test("IP budget is enforced across distinct emails", async () => {
  const redis = new FakeQuotaRedis()
  const consume = createAuthQuotaConsumer(redis)
  const limit = AUTH_QUOTA_LIMITS.signup.ip

  for (let attempt = 0; attempt < limit; attempt += 1) {
    assert.equal(await consume("signup", { ip: identity.ip, email: `person${attempt}@example.com` }), true)
  }
  assert.equal(await consume("signup", { ip: identity.ip, email: "new@example.com" }), false)
})

test("quota keys hash the email and IP instead of storing them", async () => {
  const redis = new FakeQuotaRedis()
  const consume = createAuthQuotaConsumer(redis)

  await consume("password-reset", identity)

  const keys = [...redis.counters.keys()]
  assert.equal(keys.length, 2)
  for (const key of keys) {
    assert.equal(key.includes(identity.email), false)
    assert.equal(key.includes(identity.ip), false)
    assert.match(key, /^auth:quota:password-reset:(ip|email):[0-9a-f]{64}$/)
  }
})

test("quota fails open when the counter backend is unavailable", async () => {
  const closed = new FakeQuotaRedis()
  closed.isOpen = false
  assert.equal(await createAuthQuotaConsumer(closed)("signup", identity), true)

  const failing = new FakeQuotaRedis()
  failing.eval = async () => { throw new Error("redis down") }
  assert.equal(await createAuthQuotaConsumer(failing)("signup", identity), true)
})

test("sensor budget covers three pods polling every six seconds", () => {
  const pollIntervalMs = 6000
  const pollsPerPod = SENSOR_RATE_LIMIT.windowMs / pollIntervalMs
  assert.ok(
    SENSOR_RATE_LIMIT.limit > 3 * pollsPerPod,
    `limit ${SENSOR_RATE_LIMIT.limit} must exceed three pods (${3 * pollsPerPod}) per window`,
  )
  // Still a real cap: 2400 / 15 min is well below a free-for-all.
  assert.ok(SENSOR_RATE_LIMIT.limit / (SENSOR_RATE_LIMIT.windowMs / 1000) <= 3)
})

test("sensor limiter keys by authenticated user and falls back to IP", () => {
  assert.equal(sensorRateLimitKey({ auth: { userId: "user-1" }, ip: "203.0.113.9" }), "user:user-1")
  assert.equal(sensorRateLimitKey({ auth: { userId: "  user-2  " }, ip: "203.0.113.9" }), "user:user-2")
  assert.equal(sensorRateLimitKey({ ip: "203.0.113.9" }), "ip:203.0.113.9")
  assert.equal(sensorRateLimitKey({}), "ip:unknown")
})

test("sensor route only accepts ids created by the demo or pairing flow", () => {
  for (const deviceId of ["demo-pod", "demo-pod-living", "demo-pod-bedroom", "demo-pod-1764620000000", "pod-1"]) {
    assert.equal(isSimulatorDeviceId(deviceId), true, `${deviceId} is a simulator id`)
  }

  for (const deviceId of [
    "",
    "user-1",
    "device-abc",
    "jessica",
    "pod-",
    "POD-1",
    "demo-pod-living/../admin",
    "x".repeat(65),
  ]) {
    assert.equal(isSimulatorDeviceId(deviceId), false, `${deviceId} must not be simulated`)
  }
})
