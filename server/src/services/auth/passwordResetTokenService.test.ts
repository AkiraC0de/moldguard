import assert from "node:assert/strict"
import { test } from "node:test"
import {
  createPasswordResetTokenService,
  hashPasswordResetToken,
} from "./passwordResetTokenService.js"
import { AuthenticationError } from "./authTypes.js"

class FakeRedis {
  readonly values = new Map<string, string>()
  readonly expiries = new Map<string, number>()

  async set(key: string, value: string, options: { EX: number }) {
    this.values.set(key, value)
    this.expiries.set(key, options.EX)
    return "OK"
  }

  async eval(_script: string, options: { keys: string[]; arguments: string[] }) {
    const value = this.values.get(options.keys[0])
    if (value === undefined) return null
    this.values.delete(options.keys[0])
    return value
  }
}

test("password reset tokens are stored hashed, expire, and are single-use", async () => {
  const redis = new FakeRedis()
  const service = createPasswordResetTokenService({ redis })

  const token = await service.createResetToken("user-1")
  const key = `auth:password-reset-token:${hashPasswordResetToken(token)}`

  assert.equal(redis.values.get(key), JSON.stringify({ userId: "user-1" }))
  assert.equal(redis.expiries.get(key), 600)
  assert.notEqual(redis.values.has(`auth:password-reset-token:${token}`), true)

  assert.deepEqual(await service.consumeResetToken(token), { userId: "user-1" })
  await assert.rejects(service.consumeResetToken(token))
})

test("password reset token consumption is one-time", async () => {
  const redis = new FakeRedis()
  const service = createPasswordResetTokenService({ redis })
  const token = await service.createResetToken("user-1")
  assert.deepEqual(await service.consumeResetToken(token), { userId: "user-1" })
  await assert.rejects(service.consumeResetToken(token))
})
