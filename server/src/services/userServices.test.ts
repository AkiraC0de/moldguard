import assert from "node:assert/strict"
import { test } from "node:test"
import { createUserService, type AuthDatabase, type AuthUserRecord, type UserService } from "./userServices.js"
import { InvalidCredentialsError } from "./userServices.js"

class ResetDatabase {
  userRecord: AuthUserRecord
  sessions = [{ userId: "user-1", revokedAt: null as Date | null }]
  transactionCalls = 0

  constructor(status = "active", withCredential = true) {
    this.userRecord = {
      id: "user-1",
      email: "user@example.com",
      emailVerifiedAt: new Date(),
      displayName: "User",
      status,
      credential: withCredential
        ? { passwordHash: "old-hash", failedAttempts: 4, lockedUntil: new Date(Date.now() + 60_000) }
        : null,
    }
  }

  user = {
    findUnique: async () => this.userRecord,
  }

  userCredential = {
    create: async () => undefined,
    updateMany: async ({ data }: { data: { passwordHash?: string; failedAttempts?: number; lockedUntil?: Date | null } }) => {
      if (this.userRecord.credential === null) return { count: 0 }
      this.userRecord.credential = { ...this.userRecord.credential, ...data }
      return { count: 1 }
    },
  }

  userSession = {
    updateMany: async ({ data }: { data: { revokedAt: Date } }) => {
      for (const session of this.sessions) session.revokedAt = data.revokedAt
      return { count: this.sessions.length }
    },
  }

  async $transaction<T>(callback: (transaction: unknown) => Promise<T>): Promise<T> {
    this.transactionCalls += 1
    return callback(this)
  }
}

test("resetPassword changes the password, clears lockout, and revokes sessions", async () => {
  const database = new ResetDatabase()
  const service = createUserService({
    database: database as unknown as AuthDatabase,
    hashPassword: async () => "new-hash",
  }) as UserService & { resetPassword(email: string, password: string): Promise<void> }

  await service.resetPassword(" USER@EXAMPLE.COM ", "new-password")

  assert.equal(database.userRecord.credential?.passwordHash, "new-hash")
  assert.equal(database.userRecord.credential?.failedAttempts, 0)
  assert.equal(database.userRecord.credential?.lockedUntil, null)
  assert.notEqual(database.sessions[0].revokedAt, null)
  assert.equal(database.transactionCalls, 1)
})

test("resetPassword rejects inactive and credential-less accounts without changing them", async () => {
  for (const database of [new ResetDatabase("suspended"), new ResetDatabase("active", false)]) {
    const service = createUserService({
      database: database as unknown as AuthDatabase,
      hashPassword: async () => "new-hash",
    }) as UserService & { resetPassword(email: string, password: string): Promise<void> }

    await assert.rejects(service.resetPassword("user@example.com", "new-password"), error => error instanceof InvalidCredentialsError)
    assert.equal(database.userRecord.credential?.passwordHash, database.userRecord.credential?.passwordHash === "old-hash" ? "old-hash" : undefined)
    assert.equal(database.sessions[0].revokedAt, null)
  }
})
