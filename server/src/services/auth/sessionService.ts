import type { Prisma } from "../../generated/client.js"
import { prisma } from "../../lib/prisma.js"
import type { SessionMetadata, SessionResponse } from "./authTypes.js"
import { AuthenticationError } from "./authTypes.js"
import {
  createAccessToken,
  generateRefreshToken,
  getRefreshTokenExpiry,
  hashRefreshToken,
} from "./tokenService.js"

const SESSION_SELECT = {
  id: true,
  userId: true,
  expiresAt: true,
  revokedAt: true,
  user: {
    select: {
      status: true,
    },
  },
} as const

const HISTORICAL_SESSION_SELECT = {
  userId: true,
  revokedAt: true,
} as const

type SessionRecord = {
  id: string
  userId: string
  expiresAt: Date
  revokedAt: Date | null
  user: { status: string }
}

type HistoricalSession = {
  userId: string
  revokedAt: Date | null
}

export interface SessionUserRepository {
  findFirst(args: {
    where: Prisma.UserSessionWhereInput
    select: typeof SESSION_SELECT
  }): Promise<SessionRecord | null>
  findUnique(args: {
    where: Prisma.UserSessionWhereUniqueInput
    select: typeof HISTORICAL_SESSION_SELECT
  }): Promise<HistoricalSession | null>
  updateMany(args: {
    where: Prisma.UserSessionWhereInput
    data: { revokedAt: Date }
  }): Promise<{ count: number }>
  create(args: {
    data: Prisma.UserSessionUncheckedCreateInput
    select: typeof SESSION_SELECT
  }): Promise<SessionRecord>
}

export interface SessionTransaction {
  userSession: SessionUserRepository
}

export interface SessionDatabase extends SessionTransaction {
  $transaction<T>(callback: (transaction: SessionTransaction) => Promise<T>): Promise<T>
}

function getSessionCreateData(
  userId: string,
  refreshToken: string,
  metadata: SessionMetadata,
  now: Date,
): Prisma.UserSessionUncheckedCreateInput {
  return {
    userId,
    refreshTokenHash: hashRefreshToken(refreshToken),
    userAgent: metadata.userAgent,
    ipAddress: metadata.ipAddress,
    expiresAt: getRefreshTokenExpiry(now),
  }
}

function createResponse(userId: string, refreshToken: string): SessionResponse {
  return {
    accessToken: createAccessToken(userId),
    refreshToken,
  }
}

function createSessionUserRepository(client: Pick<Prisma.TransactionClient, "userSession">): SessionUserRepository {
  return {
    findFirst: args => client.userSession.findFirst(args) as unknown as Promise<SessionRecord | null>,
    findUnique: args => client.userSession.findUnique(args) as unknown as Promise<HistoricalSession | null>,
    updateMany: args => client.userSession.updateMany(args),
    create: args => client.userSession.create(args) as unknown as Promise<SessionRecord>,
  }
}

function createSessionTransaction(client: Prisma.TransactionClient): SessionTransaction {
  return { userSession: createSessionUserRepository(client) }
}

const productionDatabase: SessionDatabase = {
  userSession: createSessionUserRepository(prisma),
  $transaction: callback => prisma.$transaction(transaction => callback(createSessionTransaction(transaction))),
}

export async function createSession(
  userId: string,
  metadata: SessionMetadata,
): Promise<SessionResponse> {
  const now = new Date()
  const refreshToken = generateRefreshToken()

  await productionDatabase.userSession.create({
    data: getSessionCreateData(userId, refreshToken, metadata, now),
    select: SESSION_SELECT,
  })

  return createResponse(userId, refreshToken)
}

type RefreshOutcome =
  | { kind: "success"; userId: string }
  | { kind: "invalid" }

async function revokeSessionsAfterReplay(
  transaction: SessionTransaction,
  refreshTokenHash: Uint8Array<ArrayBuffer>,
  now: Date,
): Promise<void> {
  const historicalSession = await transaction.userSession.findUnique({
    where: { refreshTokenHash },
    select: HISTORICAL_SESSION_SELECT,
  })

  if (historicalSession && historicalSession.revokedAt !== null) {
    await transaction.userSession.updateMany({
      where: { userId: historicalSession.userId, revokedAt: null },
      data: { revokedAt: now },
    })
  }
}

export async function refreshSessionWithDatabase(
  database: SessionDatabase,
  refreshToken: string,
  metadata: SessionMetadata,
): Promise<SessionResponse> {
  const refreshTokenHash = hashRefreshToken(refreshToken)
  const now = new Date()
  const replacementRefreshToken = generateRefreshToken()

  const outcome = await database.$transaction(async transaction => {
    const session = await transaction.userSession.findFirst({
      where: {
        refreshTokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: SESSION_SELECT,
    })

    if (!session) {
      await revokeSessionsAfterReplay(transaction, refreshTokenHash, now)
      return { kind: "invalid" as const }
    }

    if (session.user.status !== "active") {
      await transaction.userSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      })
      return { kind: "invalid" as const }
    }

    const revoked = await transaction.userSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    })

    if (revoked.count !== 1) {
      await revokeSessionsAfterReplay(transaction, refreshTokenHash, now)
      return { kind: "invalid" as const }
    }

    await transaction.userSession.create({
      data: getSessionCreateData(session.userId, replacementRefreshToken, metadata, now),
      select: SESSION_SELECT,
    })
    return { kind: "success" as const, userId: session.userId }
  })

  if (outcome.kind === "invalid") {
    throw new AuthenticationError("Invalid refresh token")
  }

  return createResponse(outcome.userId, replacementRefreshToken)
}

export async function refreshSession(
  refreshToken: string,
  metadata: SessionMetadata,
): Promise<SessionResponse> {
  return refreshSessionWithDatabase(productionDatabase, refreshToken, metadata)
}

export async function revokeSessionWithDatabase(
  database: SessionDatabase,
  refreshToken: string,
): Promise<void> {
  await database.userSession.updateMany({
    where: {
      refreshTokenHash: hashRefreshToken(refreshToken),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  })
}

export async function revokeSession(refreshToken: string): Promise<void> {
  return revokeSessionWithDatabase(productionDatabase, refreshToken)
}
