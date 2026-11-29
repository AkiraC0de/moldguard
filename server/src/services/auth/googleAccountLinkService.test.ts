import assert from "node:assert/strict"
import { test } from "node:test"
import { createGoogleAccountLinkService } from "./googleAccountLinkService.js"

const payload = { sub: "google-sub", email: "different@gmail.com", email_verified: true, iss: "https://accounts.google.com", aud: "client", exp: Math.floor(Date.now() / 1000) + 300 }

test("linking requires a valid password and stores the Google identity", async () => {
  const calls: string[] = []
  const service = createGoogleAccountLinkService({
    getUser: async () => ({ id: "user-1", status: "active", emailVerifiedAt: new Date(), credential: { passwordHash: "hash" } }),
    verifyPassword: async () => true,
    verifyGoogleIdToken: async () => payload,
    findIdentity: async () => null,
    createIdentity: async data => { calls.push(`${data.userId}:${data.providerUserId}`) },
    deleteIdentity: async () => undefined,
  })
  await service.linkGoogleAccount("user-1", "google-token", "password")
  assert.deepEqual(calls, ["user-1:google-sub"])
})

test("an identity linked to another account is rejected", async () => {
  const service = createGoogleAccountLinkService({
    getUser: async () => ({ id: "user-1", status: "active", emailVerifiedAt: new Date(), credential: { passwordHash: "hash" } }),
    verifyPassword: async () => true,
    verifyGoogleIdToken: async () => payload,
    findIdentity: async () => ({ userId: "other-user" }),
    createIdentity: async () => undefined,
    deleteIdentity: async () => undefined,
  })
  await assert.rejects(service.linkGoogleAccount("user-1", "google-token", "password"))
})

test("unlinking requires a local credential and current password", async () => {
  let deleted = false
  const service = createGoogleAccountLinkService({
    getUser: async () => ({ id: "user-1", status: "active", emailVerifiedAt: new Date(), credential: { passwordHash: "hash" } }),
    verifyPassword: async () => true,
    verifyGoogleIdToken: async () => payload,
    findIdentity: async () => ({ userId: "user-1" }),
    createIdentity: async () => undefined,
    deleteIdentity: async () => { deleted = true },
  })
  await service.unlinkGoogleAccount("user-1", "password")
  assert.equal(deleted, true)
})
