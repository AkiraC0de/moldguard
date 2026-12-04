import type { Prisma } from "../generated/client.js"
import { prisma } from "../lib/prisma.js"
import {
  PASSWORD_LOCKOUT_SECONDS,
  PASSWORD_MAX_FAILED_ATTEMPTS,
} from "../config/auth.js"
import { AuthenticationError } from "./auth/authTypes.js"
import {
  hashPassword as defaultHashPassword,
  verifyPassword as defaultVerifyPassword,
} from "./auth/passwordService.js"

const AUTH_USER_SELECT = {
  id: true,
  email: true,
  emailVerifiedAt: true,
  displayName: true,
  status: true,
  credential: {
    select: {
      passwordHash: true,
      failedAttempts: true,
      lockedUntil: true,
    },
  },
} as const

const AUTH_USER_ID_SELECT = { id: true } as const

const DUMMY_ARGON2ID_PASSWORD_HASH = "$argon2id$v=19$m=65536,t=3,p=4$d0/cwMWGIqlydfY8MPiEyQ$baLM8D5ZuVkDCqYFLNLaN9SrspKkoh1tjJ9hqbwNfJg"

export interface AuthCredentialRecord {
  passwordHash: string
  failedAttempts: number
  lockedUntil: Date | null
}

export interface AuthUserRecord {
  id: string
  email: string
  emailVerifiedAt: Date | null
  displayName: string
  status: string
  credential: AuthCredentialRecord | null
}

export interface AuthUserRepository {
  findUnique(args: {
    where: { email?: string; id?: string }
    select: typeof AUTH_USER_SELECT
  }): Promise<AuthUserRecord | null>
  create(args: {
    data: {
      email: string
      displayName: string
      emailVerifiedAt: Date
      status: string
    }
    select: typeof AUTH_USER_ID_SELECT
  }): Promise<{ id: string }>
}

export interface AuthCredentialRepository {
  create(args: {
    data: {
      userId: string
      passwordHash: string
      failedAttempts: number
      lockedUntil: Date | null
    }
  }): Promise<unknown>
  updateMany(args: {
    where: {
      userId: string
      failedAttempts?: number
      lockedUntil?: Date | null
    }
    data: {
      passwordHash?: string
      failedAttempts: number
      lockedUntil: Date | null
    }
  }): Promise<{ count: number }>
}

export interface AuthSessionRepository {
  updateMany(args: {
    where: { userId: string; revokedAt: null }
    data: { revokedAt: Date }
  }): Promise<{ count: number }>
}

export interface AuthDatabaseTransaction {
  user: AuthUserRepository
  userCredential: AuthCredentialRepository
  userSession: AuthSessionRepository
}

export interface AuthDatabase extends AuthDatabaseTransaction {
  $transaction<T>(callback: (transaction: AuthDatabaseTransaction) => Promise<T>): Promise<T>
}

export interface CreateVerifiedUserInput {
  email: string
  displayName: string
  password: string
}

export interface CreateVerifiedUserFromHashInput {
  email: string
  displayName: string
  passwordHash: string
}

export interface UserService {
  findByEmail(email: string): Promise<AuthUserRecord | null>
  createVerifiedUser(input: CreateVerifiedUserInput): Promise<{ id: string }>
  createVerifiedUserFromHash(input: CreateVerifiedUserFromHashInput): Promise<{ id: string }>
  authenticatePassword(email: string, password: string): Promise<AuthUserRecord>
  changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void>
  resetPassword(email: string, newPassword: string): Promise<void>
  resetPasswordById(userId: string, newPassword: string): Promise<void>
}

export class AccountConflictError extends Error {
  constructor() {
    super("Unable to create account")
    this.name = "AccountConflictError"
  }
}

export const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password"

export class InvalidCredentialsError extends AuthenticationError {
  constructor() {
    super(INVALID_CREDENTIALS_MESSAGE)
    this.name = "InvalidCredentialsError"
  }
}

export class InvalidCurrentPasswordError extends AuthenticationError {
  constructor() {
    super("Current password is incorrect")
    this.name = "InvalidCurrentPasswordError"
  }
}

function createUserRepository(
  client: Pick<Prisma.TransactionClient, "user" | "userCredential" | "userSession">,
): AuthDatabaseTransaction {
  return {
    user: {
      findUnique: args => client.user.findUnique(args as Parameters<typeof client.user.findUnique>[0]) as unknown as Promise<AuthUserRecord | null>,
      create: args => client.user.create(args) as unknown as Promise<{ id: string }>,
    },
    userCredential: {
      create: args => client.userCredential.create(args),
      updateMany: args => client.userCredential.updateMany(args),
    },
    userSession: {
      updateMany: args => client.userSession.updateMany(args),
    },
  }
}

const productionDatabase: AuthDatabase = {
  ...createUserRepository(prisma),
  $transaction: callback => prisma.$transaction(transaction => callback(createUserRepository(transaction))),
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "P2002"
}

function isLocked(credential: AuthCredentialRecord, now: Date): boolean {
  return credential.lockedUntil !== null && credential.lockedUntil > now
}

function isSupportedUser(user: AuthUserRecord): boolean {
  return user.status === "active"
    && user.emailVerifiedAt !== null
    && user.credential !== null
}

function sameCredentialState(
  credential: AuthCredentialRecord,
  failedAttempts: number,
  lockedUntil: Date | null,
): boolean {
  return credential.failedAttempts === failedAttempts
    && credential.lockedUntil?.getTime() === lockedUntil?.getTime()
}

export function createUserService(dependencies: {
  database?: AuthDatabase
  hashPassword?: (password: string) => Promise<string>
  verifyPassword?: (hash: string, password: string) => Promise<boolean>
} = {}): UserService {
  const database = dependencies.database ?? productionDatabase
  const hashPassword = dependencies.hashPassword ?? defaultHashPassword
  const verifyPassword = dependencies.verifyPassword ?? defaultVerifyPassword

  async function findByEmail(email: string): Promise<AuthUserRecord | null> {
    return database.user.findUnique({
      where: { email },
      select: AUTH_USER_SELECT,
    })
  }

  async function findById(userId: string): Promise<AuthUserRecord | null> {
    return database.user.findUnique({
      where: { id: userId },
      select: AUTH_USER_SELECT,
    })
  }

  async function createVerifiedUser(input: CreateVerifiedUserInput): Promise<{ id: string }> {
    const passwordHash = await hashPassword(input.password)

    return createVerifiedUserFromHash({ email: input.email, displayName: input.displayName, passwordHash })
  }

  async function createVerifiedUserFromHash(input: CreateVerifiedUserFromHashInput): Promise<{ id: string }> {

    try {
      return await database.$transaction(async transaction => {
        const user = await transaction.user.create({
          data: {
            email: input.email,
            displayName: input.displayName,
            emailVerifiedAt: new Date(),
            status: "active",
          },
          select: AUTH_USER_ID_SELECT,
        })

        await transaction.userCredential.create({
          data: {
            userId: user.id,
            passwordHash: input.passwordHash,
            failedAttempts: 0,
            lockedUntil: null,
          },
        })

        return user
      })
    } catch (error) {
      if (error instanceof AccountConflictError || isUniqueViolation(error)) {
        throw new AccountConflictError()
      }
      throw error
    }
  }

  async function clearExpiredLock(
    user: AuthUserRecord,
    credential: AuthCredentialRecord,
  ): Promise<AuthCredentialRecord> {
    const now = new Date()
    if (credential.lockedUntil === null || credential.lockedUntil > now) return credential

    const cleared = await database.userCredential.updateMany({
      where: {
        userId: user.id,
        failedAttempts: credential.failedAttempts,
        lockedUntil: credential.lockedUntil,
      },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
      },
    })
    if (cleared.count === 1) {
      return { ...credential, failedAttempts: 0, lockedUntil: null }
    }

    const latestUser = await findByEmail(user.email)
    if (latestUser === null || !isSupportedUser(latestUser) || latestUser.credential === null) {
      throw new InvalidCredentialsError()
    }
    if (isLocked(latestUser.credential, new Date())) {
      throw new InvalidCredentialsError()
    }
    return latestUser.credential
  }

  async function recordPasswordFailure(
    user: AuthUserRecord,
    initialCredential: AuthCredentialRecord,
  ): Promise<void> {
    let credential = initialCredential

    while (true) {
      const now = new Date()
      if (credential.lockedUntil !== null && credential.lockedUntil <= now) {
        const cleared = await database.userCredential.updateMany({
          where: {
            userId: user.id,
            failedAttempts: credential.failedAttempts,
            lockedUntil: credential.lockedUntil,
          },
          data: {
            failedAttempts: 0,
            lockedUntil: null,
          },
        })
        if (cleared.count === 1) {
          credential = { ...credential, failedAttempts: 0, lockedUntil: null }
          continue
        }
      }

      if (isLocked(credential, now)) {
        throw new InvalidCredentialsError()
      }

      const failedAttempts = credential.failedAttempts + 1
      const lockedUntil = failedAttempts >= PASSWORD_MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + PASSWORD_LOCKOUT_SECONDS * 1000)
        : null
      const updated = await database.userCredential.updateMany({
        where: {
          userId: user.id,
          failedAttempts: credential.failedAttempts,
          lockedUntil: credential.lockedUntil,
        },
        data: {
          failedAttempts,
          lockedUntil,
        },
      })

      if (updated.count === 1) return

      const latestUser = await findByEmail(user.email)
      if (latestUser === null || !isSupportedUser(latestUser) || latestUser.credential === null) {
        throw new InvalidCredentialsError()
      }
      credential = latestUser.credential
    }
  }

  async function authenticatePassword(email: string, password: string): Promise<AuthUserRecord> {
    const user = await findByEmail(email)
    if (user === null || !isSupportedUser(user) || user.credential === null) {
      await verifyPassword(DUMMY_ARGON2ID_PASSWORD_HASH, password)
      throw new InvalidCredentialsError()
    }

    let credential = user.credential
    const now = new Date()
    if (isLocked(credential, now)) {
      throw new InvalidCredentialsError()
    }
    credential = await clearExpiredLock(user, credential)

    const passwordMatches = await verifyPassword(credential.passwordHash, password)
    if (!passwordMatches) {
      await recordPasswordFailure(user, credential)
      throw new InvalidCredentialsError()
    }

    let reset = await database.userCredential.updateMany({
      where: {
        userId: user.id,
        failedAttempts: credential.failedAttempts,
        lockedUntil: credential.lockedUntil,
      },
      data: {
        failedAttempts: 0,
        lockedUntil: null,
      },
    })
    if (reset.count !== 1) {
      const latestUser = await findByEmail(user.email)
      if (latestUser === null || !isSupportedUser(latestUser) || latestUser.credential === null) {
        throw new InvalidCredentialsError()
      }
      reset = sameCredentialState(latestUser.credential, 0, null)
        ? { count: 1 }
        : await database.userCredential.updateMany({
          where: {
            userId: user.id,
            failedAttempts: latestUser.credential.failedAttempts,
            lockedUntil: latestUser.credential.lockedUntil,
          },
          data: {
            failedAttempts: 0,
            lockedUntil: null,
          },
        })
    }
    if (reset.count !== 1) throw new InvalidCredentialsError()

    return {
      ...user,
      credential: { ...credential, failedAttempts: 0, lockedUntil: null },
    }
  }

  async function changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await findById(userId)
    if (user === null) throw new InvalidCurrentPasswordError()

    // Reuse sign-in's verification path so a wrong current password spends the
    // same failed-attempt budget and lockout. Unsupported accounts (suspended,
    // unverified, or Google-only with no credential) fail the same generic way.
    try {
      await authenticatePassword(user.email, currentPassword)
    } catch (error) {
      if (error instanceof InvalidCredentialsError) throw new InvalidCurrentPasswordError()
      throw error
    }

    // resetPasswordById hashes the new password, clears the credential lock
    // state, and revokes every active session.
    await resetPasswordById(user.id, newPassword)
  }

  async function resetPasswordById(userId: string, newPassword: string): Promise<void> {
    const passwordHash = await hashPassword(newPassword)

    await database.$transaction(async transaction => {
      const user = await transaction.user.findUnique({ where: { id: userId }, select: AUTH_USER_SELECT })
      // Google-first accounts have no credential yet; resetting a password creates one.
      if (user === null || user.status !== "active" || user.emailVerifiedAt === null) {
        throw new InvalidCredentialsError()
      }

      const updated = await transaction.userCredential.updateMany({
        where: { userId: user.id },
        data: {
          passwordHash,
          failedAttempts: 0,
          lockedUntil: null,
        },
      })
      if (updated.count === 0) {
        await transaction.userCredential.create({
          data: { userId: user.id, passwordHash, failedAttempts: 0, lockedUntil: null },
        })
      } else if (updated.count !== 1) {
        throw new InvalidCredentialsError()
      }

      await transaction.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    })
  }

  async function resetPassword(email: string, newPassword: string): Promise<void> {
    const user = await findByEmail(email.trim().toLowerCase())
    if (user === null) throw new InvalidCredentialsError()
    return resetPasswordById(user.id, newPassword)
  }

  return { findByEmail, createVerifiedUser, createVerifiedUserFromHash, authenticatePassword, changePassword, resetPassword, resetPasswordById }
}

const defaultUserService = createUserService()

export const findUserByEmail = defaultUserService.findByEmail
export const createVerifiedUser = defaultUserService.createVerifiedUser
export const createVerifiedUserFromHash = defaultUserService.createVerifiedUserFromHash
export const authenticatePassword = defaultUserService.authenticatePassword
export const changePassword = defaultUserService.changePassword
export const resetPassword = defaultUserService.resetPassword
export const resetPasswordById = defaultUserService.resetPasswordById
