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
} as const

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

export async function createSession(
  userId: string,
  metadata: SessionMetadata,
): Promise<SessionResponse> {
  const now = new Date()
  const refreshToken = generateRefreshToken()

  await prisma.userSession.create({
    data: getSessionCreateData(userId, refreshToken, metadata, now),
    select: SESSION_SELECT,
  })

  return createResponse(userId, refreshToken)
}

export async function refreshSession(
  refreshToken: string,
  metadata: SessionMetadata,
): Promise<SessionResponse> {
  const refreshTokenHash = hashRefreshToken(refreshToken)
  const now = new Date()
  const replacementRefreshToken = generateRefreshToken()

  const userId = await prisma.$transaction(async transaction => {
    const session = await transaction.userSession.findFirst({
      where: {
        refreshTokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: SESSION_SELECT,
    })

    if (!session) {
      const historicalSession = await transaction.userSession.findUnique({
        where: { refreshTokenHash },
        select: { userId: true, revokedAt: true },
      })

      if (historicalSession && historicalSession.revokedAt !== null) {
        await transaction.userSession.updateMany({
          where: { userId: historicalSession.userId, revokedAt: null },
          data: { revokedAt: now },
        })
      }

      throw new AuthenticationError("Invalid refresh token")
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
      const historicalSession = await transaction.userSession.findUnique({
        where: { refreshTokenHash },
        select: { userId: true, revokedAt: true },
      })

      if (historicalSession && historicalSession.revokedAt !== null) {
        await transaction.userSession.updateMany({
          where: { userId: historicalSession.userId, revokedAt: null },
          data: { revokedAt: now },
        })
      }

      throw new AuthenticationError("Invalid refresh token")
    }

    await transaction.userSession.create({
      data: getSessionCreateData(session.userId, replacementRefreshToken, metadata, now),
      select: SESSION_SELECT,
    })
    return session.userId
  })

  return createResponse(userId, replacementRefreshToken)
}

export async function revokeSession(refreshToken: string): Promise<void> {
  await prisma.userSession.updateMany({
    where: {
      refreshTokenHash: hashRefreshToken(refreshToken),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  })
}