import assert from "node:assert/strict"
import { test } from "node:test"
import {
  PENDING_SIGNUP_TTL_SECONDS,

  PENDING_SIGNUP_DELETE_SCRIPT,
  PENDING_SIGNUP_REBIND_SCRIPT,
  buildPendingSignupKey,
  createPendingSignupService,
  type PendingSignupRedis,
} from "./pendingSignupService.js"

type StoredValue = {
  value: string
  expiresAt: number
}

class FakeRedis implements PendingSignupRedis {
  private readonly values = new Map<string, StoredValue>()
  private now = Date.now()

  read(key: string): string | null {
    return this.getValue(key)
  }

  ttl(key: string): number | null {
    const stored = this.values.get(key)
    if (stored === undefined) return null
    return Math.max(0, Math.ceil((stored.expiresAt - this.now) / 1000))
  }

  advance(seconds: number): void {
    this.now += seconds * 1000
  }

  async set(key: string, value: string, options: { EX: number }): Promise<"OK"> {
    this.values.set(key, {
      value,
      expiresAt: this.now + options.EX * 1000,
    })
    return "OK"
  }

  async get(key: string): Promise<string | null> {
    return this.getValue(key)
  }

  async eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<number> {

    if (script !== PENDING_SIGNUP_DELETE_SCRIPT && script !== PENDING_SIGNUP_REBIND_SCRIPT) throw new Error("Unexpected Redis script")

    if (script === PENDING_SIGNUP_REBIND_SCRIPT) {
      const rawChallenge = this.getValue(options.keys[0])
      const rawPending = this.getValue(options.keys[1])
      if (rawChallenge === null || rawPending === null) return 0
      const challenge = JSON.parse(rawChallenge) as { reservationId?: string }
      const record = JSON.parse(rawPending) as { reservationId?: string }
      if (challenge.reservationId !== options.arguments[1] || record.reservationId !== options.arguments[0]) return 0
      this.values.set(options.keys[1], {
        value: JSON.stringify({ ...record, reservationId: options.arguments[1] }),
        expiresAt: this.values.get(options.keys[0])!.expiresAt,
      })
      return 1
    }

    const raw = this.getValue(options.keys[0])
    if (raw === null) return 0
    const record = JSON.parse(raw) as { reservationId?: string }
    if (record.reservationId !== options.arguments[0]) return 0
    this.values.delete(options.keys[0])
    return 1
  }

  private getValue(key: string): string | null {
    const stored = this.values.get(key)
    if (stored === undefined) return null
    if (stored.expiresAt <= this.now) {
      this.values.delete(key)
      return null
    }
    return stored.value
  }
}

function createFixture() {
  const redis = new FakeRedis()
  const service = createPendingSignupService({ redis })
  return { redis, service }
}

test("builds a normalized pending-signup key", () => {
  assert.equal(
    buildPendingSignupKey(" Person@Example.COM "),
    "auth:signup-pending:person@example.com",
  )
})

test("stores only the pending signup hash with the OTP TTL", async () => {
  const { redis, service } = createFixture()
  const email = "person@example.com"

  await service.store({
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
  }, "reservation-1")

  const raw = redis.read(buildPendingSignupKey(email))
  assert.notEqual(raw, null)
  assert.equal(raw!.includes("plaintext-password"), false)
  assert.deepEqual(JSON.parse(raw!), {
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
    reservationId: "reservation-1",
  })
  assert.equal(redis.ttl(buildPendingSignupKey(email)), PENDING_SIGNUP_TTL_SECONDS)
})

test("reads valid state and rejects missing, expired, malformed, and invalid records", async () => {
  const { redis, service } = createFixture()
  const email = "person@example.com"

  assert.equal(await service.get(email), null)

  await redis.set(buildPendingSignupKey(email), "not-json", { EX: PENDING_SIGNUP_TTL_SECONDS })
  assert.equal(await service.get(email), null)

  await service.store({
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
  }, "reservation-1")
  assert.deepEqual(await service.get(email), {
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
    reservationId: "reservation-1",
  })

  await redis.set(buildPendingSignupKey(email), JSON.stringify({ email, displayName: "", passwordHash: "hash", reservationId: "id" }), { EX: PENDING_SIGNUP_TTL_SECONDS })
  assert.equal(await service.get(email), null)

  redis.advance(PENDING_SIGNUP_TTL_SECONDS)
  assert.equal(await service.get(email), null)
})

test("deletes only the matching reservation", async () => {
  const { redis, service } = createFixture()
  const email = "person@example.com"
  const input = {
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
  }

  await service.store(input, "old-reservation")
  assert.equal(await service.deleteIfReservationMatches(email, "wrong-reservation"), false)
  assert.notEqual(redis.read(buildPendingSignupKey(email)), null)

  await service.store(input, "new-reservation")
  assert.equal(await service.deleteIfReservationMatches(email, "old-reservation"), false)
  assert.notEqual(redis.read(buildPendingSignupKey(email)), null)

  assert.equal(await service.deleteIfReservationMatches(email, "new-reservation"), true)
  assert.equal(redis.read(buildPendingSignupKey(email)), null)
})

test("rebinds a pending signup only from its current reservation", async () => {
  const { redis, service } = createFixture()
  const email = "person@example.com"
  await service.store({
    email,
    displayName: "Person Example",
    passwordHash: "$argon2id$v=19$m=65536,t=3,p=4$hash",
  }, "old-reservation")
  await redis.set("challenge-key", JSON.stringify({ reservationId: "new-reservation" }), {
    EX: PENDING_SIGNUP_TTL_SECONDS,
  })

  assert.equal(await service.rebindReservation(email, "wrong-reservation", "new-reservation", "challenge-key"), false)
  assert.equal((await service.get(email))?.reservationId, "old-reservation")
  assert.equal(await service.rebindReservation(email, "old-reservation", "new-reservation", "challenge-key"), true)
  assert.equal((await service.get(email))?.reservationId, "new-reservation")
  assert.notEqual(redis.read(buildPendingSignupKey(email)), null)
})
