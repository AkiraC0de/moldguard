import assert from "node:assert/strict"
import { test } from "node:test"
import type { SessionDatabase } from "./sessionService.js"
import {
  refreshSessionWithDatabase,
  revokeSessionWithDatabase,
} from "./sessionService.js"
import { AuthenticationError } from "./authTypes.js"
import { generateRefreshToken, hashRefreshToken, verifyAccessToken } from "./tokenService.js"

interface StoredSession {
  id: string
  userId: string
  user: { status: string }
  refreshTokenHash: Uint8Array
  userAgent?: string
  ipAddress?: string
  expiresAt: Date
  revokedAt: Date | null
}

type SessionWhere = {
  id?: string
  userId?: string
  refreshTokenHash?: Uint8Array
  revokedAt?: null
  expiresAt?: { gt: Date }
}

function hashesEqual(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index])
}

function matchesWhere(session: StoredSession, where: SessionWhere): boolean {
  if (where.id !== undefined && session.id !== where.id) return false
  if (where.userId !== undefined && session.userId !== where.userId) return false
  if (where.refreshTokenHash !== undefined && !hashesEqual(session.refreshTokenHash, where.refreshTokenHash)) {
    return false
  }
  if (where.revokedAt === null && session.revokedAt !== null) return false
  if (where.expiresAt !== undefined && session.expiresAt <= where.expiresAt.gt) return false
  return true
}

function cloneSession(session: StoredSession): StoredSession {
  return {
    ...session,
    user: { ...session.user },
    refreshTokenHash: new Uint8Array(session.refreshTokenHash),
    expiresAt: new Date(session.expiresAt),
    revokedAt: session.revokedAt === null ? null : new Date(session.revokedAt),
  }
}

class FakeSessionDatabase {
  sessions: StoredSession[] = []
  private nextId = 1

  get userSession(): Pick<SessionDatabase["userSession"], "updateMany"> {
    return {
      updateMany: async ({ where, data }) => {
        let count = 0
        for (const session of this.sessions) {
          if (matchesWhere(session, where as SessionWhere)) {
            session.revokedAt = data.revokedAt
            count += 1
          }
        }
        return { count }
      },
    }
  }

  addSession(userId: string, refreshToken: string, options: { revokedAt?: Date; expiresAt?: Date; status?: string } = {}): void {
    this.sessions.push({
      id: `session-${this.nextId++}`,
      userId,
      user: { status: options.status ?? "active" },
      refreshTokenHash: hashRefreshToken(refreshToken),
      expiresAt: options.expiresAt ?? new Date(Date.now() + 60_000),
      revokedAt: options.revokedAt ?? null,
    })
  }

  async $transaction(callback: (transaction: unknown) => Promise<unknown>): Promise<unknown> {
    const workingSessions = this.sessions.map(cloneSession)
    const transaction = {
      userSession: {
        findFirst: async ({ where }: { where: SessionWhere }) => {
          const session = workingSessions.find(candidate => matchesWhere(candidate, where))
          return session === undefined ? null : cloneSession(session)
        },
        findUnique: async ({ where }: { where: { refreshTokenHash: Uint8Array } }) => {
          const session = workingSessions.find(candidate => hashesEqual(candidate.refreshTokenHash, where.refreshTokenHash))
          return session === undefined ? null : { userId: session.userId, revokedAt: session.revokedAt }
        },
        updateMany: async ({ where, data }: { where: SessionWhere; data: { revokedAt: Date } }) => {
          let count = 0
          for (const session of workingSessions) {
            if (matchesWhere(session, where)) {
              session.revokedAt = data.revokedAt
              count += 1
            }
          }
          return { count }
        },
        create: async ({ data }: {
          data: {
            userId: string
            refreshTokenHash: Uint8Array
            userAgent?: string
            ipAddress?: string
            expiresAt: Date
          }
        }) => {
          const session: StoredSession = {
            id: `session-${this.nextId++}`,
            userId: data.userId,
            user: { status: "active" },
            refreshTokenHash: new Uint8Array(data.refreshTokenHash),
            userAgent: data.userAgent,
            ipAddress: data.ipAddress,
            expiresAt: new Date(data.expiresAt),
            revokedAt: null,
          }
          workingSessions.push(session)
          return cloneSession(session)
        },
      },
    }

    const result = await callback(transaction)
    this.sessions = workingSessions
    return result
  }
}

function getSession(database: FakeSessionDatabase, refreshToken: string): StoredSession {
  const hash = hashRefreshToken(refreshToken)
  const session = database.sessions.find(candidate => hashesEqual(candidate.refreshTokenHash, hash))
  if (session === undefined) throw new Error("test session not found")
  return session
}

test("refreshSession rotates an active token and revokes its predecessor", async () => {
  const database = new FakeSessionDatabase()
  const refreshToken = generateRefreshToken()
  database.addSession("user-1", refreshToken)

  const response = await refreshSessionWithDatabase(
    database as unknown as SessionDatabase,
    refreshToken,
    { userAgent: "new-agent", ipAddress: "127.0.0.1" },
  )

  assert.notEqual(response.refreshToken, refreshToken)
  assert.equal(verifyAccessToken(response.accessToken).sub, "user-1")
  assert.notEqual(getSession(database, refreshToken).revokedAt, null)
  const replacement = getSession(database, response.refreshToken)
  assert.equal(replacement.userId, "user-1")
  assert.equal(replacement.userAgent, "new-agent")
  assert.equal(replacement.ipAddress, "127.0.0.1")
  assert.equal(replacement.revokedAt, null)
})

test("refreshSession commits all-session revocation before rejecting a replay", async () => {
  const database = new FakeSessionDatabase()
  const replayedToken = generateRefreshToken()
  const siblingToken = generateRefreshToken()
  database.addSession("user-1", replayedToken, { revokedAt: new Date(Date.now() - 1_000) })
  database.addSession("user-1", siblingToken)

  await assert.rejects(
    refreshSessionWithDatabase(database as unknown as SessionDatabase, replayedToken, {}),
    error => error instanceof AuthenticationError && error.message === "Invalid refresh token",
  )

  assert.notEqual(getSession(database, siblingToken).revokedAt, null)
})

test("refreshSession rejects an unknown token without changing sessions", async () => {
  const database = new FakeSessionDatabase()
  const existingToken = generateRefreshToken()
  database.addSession("user-1", existingToken)
  const before = database.sessions.map(cloneSession)

  await assert.rejects(
    refreshSessionWithDatabase(database as unknown as SessionDatabase, generateRefreshToken(), {}),
    error => error instanceof AuthenticationError && error.message === "Invalid refresh token",
  )

  assert.deepEqual(database.sessions, before)
})

test("refreshSession revokes but does not rotate a suspended user's session", async () => {
  const database = new FakeSessionDatabase()
  const refreshToken = generateRefreshToken()
  database.addSession("user-1", refreshToken, { status: "suspended" })

  await assert.rejects(
    refreshSessionWithDatabase(database as unknown as SessionDatabase, refreshToken, {}),
    error => error instanceof AuthenticationError && error.message === "Invalid refresh token",
  )

  assert.notEqual(getSession(database, refreshToken).revokedAt, null)
})

test("revokeSession revokes a matching session and is idempotent for logout", async () => {
  const database = new FakeSessionDatabase()
  const refreshToken = generateRefreshToken()
  database.addSession("user-1", refreshToken)

  await revokeSessionWithDatabase(database as unknown as SessionDatabase, refreshToken)
  const revokedAt = getSession(database, refreshToken).revokedAt
  assert.notEqual(revokedAt, null)

  await revokeSessionWithDatabase(database as unknown as SessionDatabase, refreshToken)
  assert.equal(getSession(database, refreshToken).revokedAt, revokedAt)
})
