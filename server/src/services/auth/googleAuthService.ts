import { OAuth2Client } from "google-auth-library"
import { z } from "zod"

import { env } from "../../config/env.js"
import { prisma } from "../../lib/prisma.js"
import { AuthenticationError } from "./authTypes.js"
import type { SessionMetadata, SessionResponse } from "./authTypes.js"
import { createSession } from "./sessionService.js"

const GOOGLE_PROVIDER = "google"
const GOOGLE_ISSUER = "https://accounts.google.com"
const GOOGLE_USER_SELECT = {
  id: true,
  status: true,
} as const

export type GooglePayload = {
  sub: string
  email: string
  email_verified: boolean
  name?: string
  picture?: string
  iss?: string
  aud?: string
  exp?: number
}

export interface GoogleAuthDatabase {
  userIdentity: {
    findUnique(args: {
      where: { provider_providerUserId: { provider: string; providerUserId: string } }
      select: { id: true; userId: true; user: { select: typeof GOOGLE_USER_SELECT } }
    }): Promise<{ id: string; userId: string; user: { id: string; status: string } } | null>
    create(args: {
      data: {
        userId: string
        provider: string
        providerUserId: string
        providerEmail: string
      }
      select: { userId: true }
    }): Promise<{ userId: string }>
    update(args: {
      where: { id: string }
      data: { providerEmail: string; lastUsedAt: Date }
      select: { userId: true }
    }): Promise<{ userId: string }>
  }
  user: {
    findUnique(args: {
      where: { email: string }
      select: { id: true; status: true }
    }): Promise<{ id: string; status: string } | null>
    create(args: {
      data: {
        email: string
        displayName: string
        avatarUrl?: string
        emailVerifiedAt: Date
        status: string
      }
      select: { id: true }
    }): Promise<{ id: string }>
  }
  $transaction<T>(callback: (transaction: GoogleAuthDatabase) => Promise<T>): Promise<T>
}

const productionDatabase: GoogleAuthDatabase = {
  userIdentity: {
    findUnique: args => prisma.userIdentity.findUnique(args) as unknown as Promise<{ id: string; userId: string; user: { id: string; status: string } } | null>,
    create: args => prisma.userIdentity.create(args) as unknown as Promise<{ userId: string }>,
    update: args => prisma.userIdentity.update(args) as unknown as Promise<{ userId: string }>,
  },
  user: {
    findUnique: args => prisma.user.findUnique(args) as unknown as Promise<{ id: string; status: string } | null>,
    create: args => prisma.user.create(args) as unknown as Promise<{ id: string }>,
  },
  $transaction: callback => prisma.$transaction(transaction => callback({
    userIdentity: {
      findUnique: args => transaction.userIdentity.findUnique(args) as unknown as Promise<{ id: string; userId: string; user: { id: string; status: string } } | null>,
      create: args => transaction.userIdentity.create(args) as unknown as Promise<{ userId: string }>,
      update: args => transaction.userIdentity.update(args) as unknown as Promise<{ userId: string }>,
    },
    user: {
      findUnique: args => transaction.user.findUnique(args) as unknown as Promise<{ id: string; status: string } | null>,
      create: args => transaction.user.create(args) as unknown as Promise<{ id: string }>,
    },
    $transaction: async () => Promise.reject(new Error("Nested transactions are not supported")),
  })),
}

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID)
const googleEmail = z.email()

export interface GoogleAuthDependencies {
  verifyIdToken?: (idToken: string) => Promise<GooglePayload>
  database?: GoogleAuthDatabase
  createSession?: (userId: string, metadata: SessionMetadata) => Promise<SessionResponse>
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase()
  if (!googleEmail.safeParse(normalized).success) {
    throw new AuthenticationError("Invalid Google identity")
  }
  return normalized
}

function validateGooglePayload(payload: GooglePayload): GooglePayload {
  if (
    (payload.iss !== GOOGLE_ISSUER && payload.iss !== "accounts.google.com")
    || payload.aud !== env.GOOGLE_CLIENT_ID
    || typeof payload.sub !== "string"
    || payload.sub.length === 0
    || typeof payload.email !== "string"
    || payload.email_verified !== true
    || typeof payload.exp !== "number"
    || payload.exp <= Math.floor(Date.now() / 1000)
  ) {
    throw new AuthenticationError("Invalid Google identity")
  }

  normalizeEmail(payload.email)
  return payload
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "P2002"
}

export async function verifyGoogleIdToken(idToken: string): Promise<GooglePayload> {
  let ticket
  try {
    ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    })
  } catch {
    throw new AuthenticationError("Invalid Google identity")
  }
  const payload = ticket.getPayload() as GooglePayload | undefined
  if (payload === undefined) throw new AuthenticationError("Invalid Google identity")
  return validateGooglePayload(payload)
}

export function createGoogleAuthService(dependencies: GoogleAuthDependencies = {}) {
  const verify = dependencies.verifyIdToken ?? verifyGoogleIdToken
  const database = dependencies.database ?? productionDatabase
  const issueSession = dependencies.createSession ?? createSession

  async function authenticate(idToken: string, metadata: SessionMetadata): Promise<SessionResponse> {
    if (typeof idToken !== "string" || idToken.length < 20 || idToken.length > 16_384) {
      throw new AuthenticationError("Invalid Google identity")
    }

    let payload: GooglePayload
    try {
      payload = validateGooglePayload(await verify(idToken))
    } catch (error) {
      if (error instanceof AuthenticationError) throw error
      throw new AuthenticationError("Invalid Google identity")
    }
    const email = normalizeEmail(payload.email)
    const existingIdentity = await database.userIdentity.findUnique({
      where: { provider_providerUserId: { provider: GOOGLE_PROVIDER, providerUserId: payload.sub } },
      select: { id: true, userId: true, user: { select: GOOGLE_USER_SELECT } },
    })

    let userId: string
    if (existingIdentity !== null) {
      if (existingIdentity.user.status !== "active") throw new AuthenticationError("Invalid Google identity")
      userId = (await database.userIdentity.update({
        where: { id: existingIdentity.id },
        data: { providerEmail: email, lastUsedAt: new Date() },
        select: { userId: true },
      })).userId
    } else {
      const localUser = await database.user.findUnique({
        where: { email },
        select: { id: true, status: true },
      })
      if (localUser !== null) throw new AuthenticationError("Google account requires linking")

      try {
        userId = await database.$transaction(async transaction => {
          const user = await transaction.user.create({
            data: {
              email,
              displayName: payload.name?.trim() || email.split("@")[0],
              avatarUrl: payload.picture,
              emailVerifiedAt: new Date(),
              status: "active",
            },
            select: { id: true },
          })
          await transaction.userIdentity.create({
            data: {
              userId: user.id,
              provider: GOOGLE_PROVIDER,
              providerUserId: payload.sub,
              providerEmail: email,
            },
            select: { userId: true },
          })
          return user.id
        })
      } catch (error) {
        if (isUniqueViolation(error)) throw new AuthenticationError("Google account requires linking")
        throw error
      }
    }

    return issueSession(userId, metadata)
  }

  return { authenticate }
}

export const authenticateGoogle = createGoogleAuthService().authenticate
