import assert from "node:assert/strict"
import { test } from "node:test"
import { AuthenticationError, type SessionResponse } from "./authTypes.js"
import { createGoogleAuthService, type GoogleAuthDatabase, type GooglePayload } from "./googleAuthService.js"

const SESSION: SessionResponse = { accessToken: "access", refreshToken: "refresh" }

class FakeGoogleDatabase implements GoogleAuthDatabase {
  identities: Array<{ id: string; userId: string; provider: string; providerUserId: string; providerEmail: string; status: string }> = []
  users: Array<{ id: string; email: string; displayName: string; status: string }> = []
  private nextId = 1

  userIdentity = {
    findUnique: async ({ where }: { where: { provider_providerUserId: { provider: string; providerUserId: string } } }) => {
      const identity = this.identities.find(item => item.providerUserId === where.provider_providerUserId.providerUserId)
      return identity === undefined ? null : { id: identity.id, userId: identity.userId, user: { id: identity.userId, status: identity.status } }
    },
    create: async ({ data }: { data: { userId: string; provider: string; providerUserId: string; providerEmail: string } }) => {
      this.identities.push({ id: `identity-${this.nextId++}`, ...data, provider: "google", status: "active" })
      return { userId: data.userId }
    },
    update: async ({ where, data }: { where: { id: string }; data: { providerEmail: string; lastUsedAt: Date } }) => {
      const identity = this.identities.find(item => item.id === where.id)
      if (!identity) throw new Error("identity missing")
      identity.providerEmail = data.providerEmail
      return { userId: identity.userId }
    },
  }

  user = {
    findUnique: async ({ where }: { where: { email: string } }) => {
      const user = this.users.find(item => item.email === where.email)
      return user === undefined ? null : { id: user.id, status: user.status }
    },
    create: async ({ data }: { data: { email: string; displayName: string; avatarUrl?: string; emailVerifiedAt: Date; status: string } }) => {
      const user = { id: `user-${this.nextId++}`, email: data.email, displayName: data.displayName, status: data.status }
      this.users.push(user)
      return { id: user.id }
    },
  }

  async $transaction<T>(callback: (transaction: GoogleAuthDatabase) => Promise<T>): Promise<T> {
    return callback(this)
  }
}

function payload(overrides: Partial<GooglePayload> = {}): GooglePayload {
  return {
    sub: "google-sub-1",
    email: "User@Example.com",
    email_verified: true,
    name: "Google User",
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...overrides,
  }
}

test("Google auth creates a user and identity, then issues a MoldGuard session", async () => {
  const database = new FakeGoogleDatabase()
  let sessionUserId = ""
  const service = createGoogleAuthService({
    database,
    verifyIdToken: async () => payload(),
    createSession: async userId => {
      sessionUserId = userId
      return SESSION
    },
  })

  assert.deepEqual(await service.authenticate("valid-google-token-123456", {}), SESSION)
  assert.equal(database.users[0].email, "user@example.com")
  assert.equal(database.identities[0].providerUserId, "google-sub-1")
  assert.equal(sessionUserId, database.users[0].id)
})

test("Google auth signs in through an existing identity and updates last-used email", async () => {
  const database = new FakeGoogleDatabase()
  database.users.push({ id: "user-1", email: "user@example.com", displayName: "User", status: "active" })
  database.identities.push({ id: "identity-1", userId: "user-1", provider: "google", providerUserId: "google-sub-1", providerEmail: "old@example.com", status: "active" })
  const service = createGoogleAuthService({ database, verifyIdToken: async () => payload(), createSession: async userId => ({ ...SESSION, accessToken: userId }) })

  const result = await service.authenticate("valid-google-token-123456", {})
  assert.equal(result.accessToken, "user-1")
  assert.equal(database.identities[0].providerEmail, "user@example.com")
})

test("Google auth rejects auto-linking an existing local account", async () => {
  const database = new FakeGoogleDatabase()
  database.users.push({ id: "user-1", email: "user@example.com", displayName: "User", status: "active" })
  const service = createGoogleAuthService({ database, verifyIdToken: async () => payload() })

  await assert.rejects(service.authenticate("valid-google-token-123456", {}), error => error instanceof AuthenticationError)
})

test("Google auth rejects invalid token payloads and inactive identities", async () => {
  const database = new FakeGoogleDatabase()
  const invalid = createGoogleAuthService({ database, verifyIdToken: async () => payload({ email_verified: false }) })
  await assert.rejects(invalid.authenticate("valid-google-token-123456", {}), error => error instanceof AuthenticationError)

  database.users.push({ id: "user-1", email: "user@example.com", displayName: "User", status: "suspended" })
  database.identities.push({ id: "identity-1", userId: "user-1", provider: "google", providerUserId: "google-sub-1", providerEmail: "user@example.com", status: "suspended" })
  const inactive = createGoogleAuthService({ database, verifyIdToken: async () => payload() })
  await assert.rejects(inactive.authenticate("valid-google-token-123456", {}), error => error instanceof AuthenticationError)
})

test("Google auth converts verifier failures into generic authentication errors", async () => {
  const service = createGoogleAuthService({
    verifyIdToken: async () => { throw new Error("provider failure") },
  })
  await assert.rejects(service.authenticate("valid-google-token-123456", {}), error => error instanceof AuthenticationError)
})
