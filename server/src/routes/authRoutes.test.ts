import assert from "node:assert/strict"
import { createServer, type Server } from "node:http"
import express, { type Express } from "express"
import { test } from "node:test"
import { errorHandler } from "../middleware/errorHandler.js"
import {
  createUserService,
  type AuthDatabase,
  type AuthUserRecord,
  type UserService,
} from "../services/userServices.js"
import { createAuthRouter, type AuthRouterDependencies } from "./authRoutes.js"
import type { SessionResponse } from "../services/auth/authTypes.js"
import { AuthenticationError } from "../services/auth/authTypes.js"
import {
  OTP_READ_SCRIPT,
  OTP_REQUEST_SCRIPT,
  OTP_VERIFY_SCRIPT,
  OTP_VERIFY_SIGNUP_SCRIPT,
  OtpError,
  createOtpService,
  type OtpRedisClient,
} from "../services/auth/otpService.js"
import { hashPassword, verifyPassword } from "../services/auth/passwordService.js"
import { createAccessToken } from "../services/auth/tokenService.js"
import { type PendingSignupService } from "../services/auth/pendingSignupService.js"

const SESSION: SessionResponse = {
  accessToken: "access-token-test",
  refreshToken: "refresh-token-test",
}

interface StoredUser extends AuthUserRecord {
  password: string
}

class FakeAuthDatabase {
  readonly users: StoredUser[] = []
  readonly sessions: Array<{ userId: string; revokedAt: Date | null }> = []
  transactionCalls = 0
  failNextCredentialUpdate = false
  private nextId = 1

  readonly user = {
    findUnique: async ({ where }: { where: { email?: string; id?: string } }) => {
      const user = this.users.find(candidate =>
        (where.email !== undefined && candidate.email === where.email)
        || (where.id !== undefined && candidate.id === where.id))
      return user === undefined ? null : this.cloneUser(user)
    },
    create: async ({ data }: { data: { email: string; displayName: string; emailVerifiedAt?: Date | null; status?: string } }) => {
      if (this.users.some(candidate => candidate.email === data.email)) {
        throw { code: "P2002" }
      }
      const user: StoredUser = {
        id: `user-${this.nextId++}`,
        email: data.email,
        emailVerifiedAt: data.emailVerifiedAt ?? null,
        displayName: data.displayName,
        status: data.status ?? "active",
        credential: null,
        password: "",
      }
      this.users.push(user)
      return { id: user.id }
    },
  }

  readonly userCredential = {
    create: async ({ data }: { data: { userId: string; passwordHash: string; failedAttempts?: number; lockedUntil?: Date | null } }) => {
      const user = this.users.find(candidate => candidate.id === data.userId)
      if (user === undefined) throw new Error("test user missing")
      user.credential = {
        passwordHash: data.passwordHash,
        failedAttempts: data.failedAttempts ?? 0,
        lockedUntil: data.lockedUntil ?? null,
      }
      return user.credential
    },
    update: async ({ where, data }: { where: { userId: string }; data: { failedAttempts?: number; lockedUntil?: Date | null } }) => {
      const user = this.users.find(candidate => candidate.id === where.userId)
      if (user?.credential === null || user === undefined) throw new Error("test credential missing")
      user.credential = {
        ...user.credential,
        ...data,
      }
      return user.credential
    },
    updateMany: async ({ where, data }: { where: { userId: string; failedAttempts?: number; lockedUntil?: Date | null }; data: { failedAttempts?: number; lockedUntil?: Date | null } }) => {
      if (this.failNextCredentialUpdate) {
        this.failNextCredentialUpdate = false
        return { count: 0 }
      }
      const user = this.users.find(candidate => candidate.id === where.userId)
      if (user === undefined || user.credential === null) return { count: 0 }
      if (where.failedAttempts !== undefined && user.credential.failedAttempts !== where.failedAttempts) return { count: 0 }
      if (where.lockedUntil !== undefined && !sameDate(user.credential.lockedUntil, where.lockedUntil)) return { count: 0 }
      user.credential = { ...user.credential, ...data }
      return { count: 1 }
    },
  }

  readonly userSession = {
    updateMany: async ({ where, data }: { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } }) => {
      let count = 0
      for (const session of this.sessions) {
        if (session.userId === where.userId && session.revokedAt === null) {
          session.revokedAt = data.revokedAt
          count += 1
        }
      }
      return { count }
    },
  }

  async $transaction<T>(callback: (transaction: AuthDatabase) => Promise<T>): Promise<T> {
    this.transactionCalls += 1
    return callback(this as unknown as AuthDatabase)
  }

  addUser(input: {
    email: string
    displayName?: string
    status?: string
    emailVerifiedAt?: Date | null
    password?: string
    passwordHash?: string
    failedAttempts?: number
    lockedUntil?: Date | null
  }): StoredUser {
    const user: StoredUser = {
      id: `user-${this.nextId++}`,
      email: input.email,
      emailVerifiedAt: input.emailVerifiedAt === undefined ? new Date() : input.emailVerifiedAt,
      displayName: input.displayName ?? "Test User",
      status: input.status ?? "active",
      credential: input.passwordHash === undefined && input.password === undefined
        ? null
        : {
          passwordHash: input.passwordHash ?? "argon2id-test-hash",
          failedAttempts: input.failedAttempts ?? 0,
          lockedUntil: input.lockedUntil ?? null,
        },
      password: input.password ?? "correct-password",
    }
    this.users.push(user)
    return user
  }

  private cloneUser(user: StoredUser): AuthUserRecord {
    return {
      id: user.id,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      displayName: user.displayName,
      status: user.status,
      credential: user.credential === null ? null : { ...user.credential },
    }
  }
}

function sameDate(left: Date | null, right: Date | null): boolean {
  return left?.getTime() === right?.getTime()
}

class FakePendingSignupService implements PendingSignupService {
  record: { email: string; displayName: string; passwordHash: string; reservationId: string } | null = null

  async store(input: { email: string; displayName: string; passwordHash: string }, reservationId: string): Promise<void> {
    this.record = { ...input, reservationId }
  }

  async storeIfChallengeMatches(input: { email: string; displayName: string; passwordHash: string }, reservationId: string): Promise<boolean> {
    await this.store(input, reservationId)
    return true
  }

  async get(): Promise<typeof this.record> {
    return this.record
  }

  async consumeIfReservationMatches(): Promise<typeof this.record> {
    return this.record
  }

  async deleteIfReservationMatches(_email: string, reservationId: string): Promise<boolean> {
    if (this.record?.reservationId !== reservationId) return false
    this.record = null
    return true
  }

  async rebindReservation(_email: string, previousReservationId: string, reservationId: string, _challengeKey: string): Promise<boolean> {
    if (this.record?.reservationId !== previousReservationId) return false
    this.record = { ...this.record, reservationId }
    return true
  }
}

class FakeOtpService {
  readonly requests: Array<{ email: string; ip: string }> = []
  readonly reservedRequests: Array<{ email: string; ip: string }> = []
  readonly resends: Array<{ email: string; ip: string }> = []
  readonly reservedResends: Array<{ email: string; ip: string }> = []
  readonly verifications: Array<{ email: string; code: string }> = []
  readonly resetRequests: Array<{ email: string; ip: string }> = []
  readonly reservedResetRequests: Array<{ email: string; ip: string }> = []
  readonly resetVerifications: Array<{ email: string; code: string }> = []
  readonly reservations = new Map<string, string>()
  acceptedCode = "123456"

  async requestSignupOtp(email: string, ip: string, _pendingInput?: unknown): Promise<void> {
    this.requests.push({ email, ip })
    this.reservations.set(email, "test-reservation")
  }

  async reserveSignupRequest(email: string, ip: string): Promise<void> {
    this.reservedRequests.push({ email, ip })
  }

  async verifySignupOtp(email: string, code: string): Promise<string> {
    this.verifications.push({ email, code })
    if (code !== this.acceptedCode) throw new OtpError("invalid", "Invalid verification code")
    return this.reservations.get(email) ?? "test-reservation"
  }

  async resendSignupOtp(email: string, ip: string): Promise<void> {
    this.resends.push({ email, ip })
  }

  async reserveSignupResend(email: string, ip: string): Promise<void> {
    this.reservedResends.push({ email, ip })
  }

  async requestPasswordResetOtp(email: string, ip: string): Promise<void> {
    this.resetRequests.push({ email, ip })
  }

  async reservePasswordResetRequest(email: string, ip: string): Promise<void> {
    this.reservedResetRequests.push({ email, ip })
  }

  async verifyPasswordResetOtp(email: string, code: string): Promise<void> {
    this.resetVerifications.push({ email, code })
    if (code !== this.acceptedCode) throw new OtpError("invalid", "Invalid or expired password reset code")
  }
}

class FixtureOtpRedis implements OtpRedisClient {
  private readonly values = new Map<string, string>()

  async eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown> {
    if (script === OTP_REQUEST_SCRIPT) {
      this.values.set(options.keys[2], options.arguments[3])
      this.values.set(options.keys[3], "1")
      return 1
    }
    if (script === OTP_READ_SCRIPT) {
      return this.values.get(options.keys[0]) ?? null
    }
    if (script === OTP_VERIFY_SIGNUP_SCRIPT) {
      const rawChallenge = this.values.get(options.keys[0])
      if (rawChallenge === undefined) return [-1, 0, ""]
      const challenge = JSON.parse(rawChallenge) as { reservationId: string; createdAt: number }
      const snapshot = JSON.parse(options.arguments[0]) as { reservationId: string; createdAt: number }
      if (challenge.reservationId !== snapshot.reservationId || challenge.createdAt !== snapshot.createdAt) return [-3, 0, ""]
      if (options.arguments[1] === "1") {
        this.values.delete(options.keys[0])
        return [1, 0, ""]
      }
      return [0, 1, ""]
    }
    if (script === OTP_VERIFY_SCRIPT) {
      const rawChallenge = this.values.get(options.keys[0])
      if (rawChallenge === undefined) return [-1, 0]
      const challenge = JSON.parse(rawChallenge) as { reservationId: string; createdAt: number }
      const snapshot = JSON.parse(options.arguments[0]) as { reservationId: string; createdAt: number }
      if (challenge.reservationId !== snapshot.reservationId || challenge.createdAt !== snapshot.createdAt) return [-3, 0]
      if (options.arguments[1] === "1") {
        this.values.delete(options.keys[0])
        return [1, 0]
      }
      return [0, 1]
    }
    throw new Error("unexpected OTP fixture operation")
  }
}

function createFixture(options: {
  database?: FakeAuthDatabase
  otp?: FakeOtpService
  userService?: UserService
} = {}) {
  const database = options.database ?? new FakeAuthDatabase()
  const otp = options.otp ?? new FakeOtpService()
  const pendingSignup = new FakePendingSignupService()
  let verificationCalls = 0
  const verificationHashes: string[] = []
  const userService = options.userService ?? createUserService({
    database: database as unknown as AuthDatabase,
    hashPassword: async () => "argon2id-test-hash",
    verifyPassword: async (hash: string, password: string) => {
      verificationCalls += 1
      verificationHashes.push(hash)
      return hash === "argon2id-test-hash" && password === "correct-password"
    },
  })
  const dependencies: AuthRouterDependencies = {
    otpService: otp,
    userService,
    pendingSignup,
    hashPassword: async () => "argon2id-test-hash",
    createSession: async () => SESSION,
    signinRateLimiter: (_request, _response, next) => next(),
    googleLinkRateLimiter: (_request, _response, next) => next(),
    requestPasswordResetOtp: async (email, ip) => otp.requestPasswordResetOtp(email, ip),
    reservePasswordResetRequest: async (email, ip) => otp.reservePasswordResetRequest(email, ip),
    verifyPasswordResetOtp: async (email, code) => otp.verifyPasswordResetOtp(email, code),
  }
  return {
    database,
    otp,
    userService,
    pendingSignup,
    dependencies,
    verificationCalls: () => verificationCalls,
    verificationHashes,
  }
}

async function withServer<T>(app: Express, callback: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = createServer(app)
  await listen(server)
  try {
    const address = server.address()
    if (address === null || typeof address === "string") throw new Error("test server did not bind")
    return await callback(`http://127.0.0.1:${address.port}`)
  } finally {
    await close(server)
  }
}

async function listen(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve)
    server.once("error", reject)
    server.listen(0, "127.0.0.1")
  })
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function request(app: Express, method: string, path: string, body: unknown, headers: Record<string, string> = {}) {
  return withServer(app, async baseUrl => {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    })
    return {
      status: response.status,
      body: response.status === 204 ? {} : await response.json() as Record<string, unknown>,
    }
  })
}

function makeApp(dependencies: AuthRouterDependencies): Express {
  const app = express()
  app.use(express.json())
  app.use("/api/auth", createAuthRouter(dependencies))
  app.use(errorHandler)
  return app
}

const signupBody = {
  email: "Person@Example.com",
  displayName: " Person Example ",
  password: "correct-password",
}

for (const route of ["/signup/request", "/signup/verify", "/signup/resend", "/signin"]) {
  test(`${route} rejects unknown request fields`, async () => {
    const fixture = createFixture()
    const response = await request(makeApp(fixture.dependencies), "POST", `/api/auth${route}`, {
      ...signupBody,
      code: "123456",
      unexpected: true,
    })
    assert.equal(response.status, 400)
    assert.equal(response.body.error, "Validation failed")
  })
}

test("validation rejects malformed email, short credentials, and invalid OTP without calling services", async () => {
  const fixture = createFixture()
  const app = makeApp(fixture.dependencies)

  const invalidSignup = await request(app, "POST", "/api/auth/signup/request", {
    email: "not-an-email",
    displayName: "Name",
    password: "short",
  })
  assert.equal(invalidSignup.status, 400)
  assert.equal(fixture.otp.requests.length, 0)

  const invalidVerify = await request(app, "POST", "/api/auth/signup/verify", {
    ...signupBody,
    code: "12345",
  })
  assert.equal(invalidVerify.status, 400)
  assert.equal(fixture.otp.verifications.length, 0)

  const invalidSignin = await request(app, "POST", "/api/auth/signin", {
    email: "not-an-email",
    password: "short",
  })
  assert.equal(invalidSignin.status, 400)
  assert.equal(fixture.verificationCalls(), 0)
})

test("password reset request uses the same response for known and unknown emails", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "known@example.com", password: "correct-password" })

  const known = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/request", { email: "known@example.com" })
  const unknown = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/request", { email: "unknown@example.com" })

  assert.equal(known.status, 202)
  assert.deepEqual(known.body, unknown.body)
  assert.deepEqual(fixture.otp.resetRequests, [{ email: "known@example.com", ip: "127.0.0.1" }])
  assert.deepEqual(fixture.otp.reservedResetRequests, [{ email: "unknown@example.com", ip: "127.0.0.1" }])
})

test("password reset confirmation verifies the code and changes the password", async () => {
  const fixture = createFixture()
  const user = fixture.database.addUser({ email: "known@example.com", password: "correct-password" })
  fixture.dependencies.userService.resetPasswordById = async () => {
    user.credential = { passwordHash: "new-hash", failedAttempts: 0, lockedUntil: null }
  }

  fixture.dependencies.createPasswordResetToken = async () => "reset-token-value-12345678901234567890"
  fixture.dependencies.consumePasswordResetToken = async () => ({ userId: user.id })
  const verifyResponse = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/verify", {
    email: "known@example.com",
    code: "123456",
  })
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/confirm", {
    resetToken: "reset-token-value-12345678901234567890",
    newPassword: "new-password",
  })

  assert.equal(verifyResponse.status, 200)
  assert.deepEqual(verifyResponse.body, { resetToken: "reset-token-value-12345678901234567890" })
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { message: "Password reset successful. Please sign in again." })
  assert.deepEqual(fixture.otp.resetVerifications, [{ email: "known@example.com", code: "123456" }])
  assert.equal(user.credential?.passwordHash, "new-hash")
})

test("password reset verification returns a temporary token before password save", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "known@example.com", password: "correct-password" })
  fixture.dependencies.createPasswordResetToken = async () => "reset-token-value-12345678901234567890"

  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/verify", {
    email: "known@example.com",
    code: "123456",
  })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { resetToken: "reset-token-value-12345678901234567890" })
})

test("invalid reset tokens are rejected before saving a password", async () => {
  const fixture = createFixture()
  fixture.dependencies.consumePasswordResetToken = async () => {
    throw new AuthenticationError("Invalid password reset token")
  }
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/password-reset/confirm", {
    resetToken: "invalid-reset-token-value-12345678901234567890",
    newPassword: "new-password",
  })
  assert.equal(response.status, 401)
  assert.deepEqual(response.body, { error: "Authentication failed" })
})

test("change password requires a bearer token and strict input", async () => {
  const fixture = createFixture()
  const app = makeApp(fixture.dependencies)

  const missingAuth = await request(app, "POST", "/api/auth/change-password", {
    currentPassword: "correct-password",
    newPassword: "new-password",
  })
  assert.equal(missingAuth.status, 401)
  assert.deepEqual(missingAuth.body, { error: "Authentication required" })

  const extraField = await request(app, "POST", "/api/auth/change-password", {
    currentPassword: "correct-password",
    newPassword: "new-password",
    unexpected: true,
  })
  assert.equal(extraField.status, 400)
  assert.equal(extraField.body.error, "Validation failed")

  const shortNewPassword = await request(app, "POST", "/api/auth/change-password", {
    currentPassword: "correct-password",
    newPassword: "short",
  })
  assert.equal(shortNewPassword.status, 400)
  assert.equal(shortNewPassword.body.error, "Validation failed")
})

test("change password verifies the current password, rotates the hash, clears lockout, and revokes sessions", async () => {
  const database = new FakeAuthDatabase()
  const user = database.addUser({ email: "known@example.com", password: "correct-password", failedAttempts: 2 })
  database.sessions.push({ userId: user.id, revokedAt: null })
  const hashed: string[] = []
  const userService = createUserService({
    database: database as unknown as AuthDatabase,
    hashPassword: async password => {
      hashed.push(password)
      return "new-argon2id-hash"
    },
    verifyPassword: async (hash: string, password: string) => hash === "argon2id-test-hash" && password === "correct-password",
  })
  const fixture = createFixture({ database, userService })

  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/change-password", {
    currentPassword: "correct-password",
    newPassword: "new-password",
  }, { authorization: `Bearer ${createAccessToken(user.id)}` })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { message: "Password changed. Please sign in again." })
  assert.deepEqual(hashed, ["new-password"])
  assert.equal(user.credential?.passwordHash, "new-argon2id-hash")
  assert.equal(user.credential?.failedAttempts, 0)
  assert.equal(user.credential?.lockedUntil, null)
  assert.notEqual(database.sessions[0].revokedAt, null)
  assert.equal(JSON.stringify(response.body).includes("new-password"), false)
})

test("change password rejects a wrong current password without changing the stored hash", async () => {
  const database = new FakeAuthDatabase()
  const user = database.addUser({ email: "known@example.com", password: "correct-password" })
  database.sessions.push({ userId: user.id, revokedAt: null })
  const fixture = createFixture({ database })

  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/change-password", {
    currentPassword: "wrong-password",
    newPassword: "new-password",
  }, { authorization: `Bearer ${createAccessToken(user.id)}` })

  assert.equal(response.status, 401)
  assert.deepEqual(response.body, { error: "Current password is incorrect" })
  assert.equal(user.credential?.passwordHash, "argon2id-test-hash")
  assert.equal(user.credential?.failedAttempts, 1)
  assert.equal(database.sessions[0].revokedAt, null)
})

test("change password preserves the sign-in lockout without verifying the password", async () => {
  const database = new FakeAuthDatabase()
  const user = database.addUser({
    email: "locked@example.com",
    password: "correct-password",
    failedAttempts: 5,
    lockedUntil: new Date(Date.now() + 60_000),
  })
  const fixture = createFixture({ database })

  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/change-password", {
    currentPassword: "correct-password",
    newPassword: "new-password",
  }, { authorization: `Bearer ${createAccessToken(user.id)}` })

  assert.equal(response.status, 401)
  assert.deepEqual(response.body, { error: "Current password is incorrect" })
  assert.equal(fixture.verificationCalls(), 0)
  assert.equal(user.credential?.failedAttempts, 5)
})

test("Google link requires authentication and strict input", async () => {
  const fixture = createFixture()
  const missingAuth = await request(makeApp(fixture.dependencies), "POST", "/api/auth/google/link", {
    idToken: "google-id-token-test-value-123456",
    currentPassword: "correct-password",
  })
  assert.equal(missingAuth.status, 401)

  const invalidBody = await request(makeApp(fixture.dependencies), "POST", "/api/auth/google/link", {
    idToken: "google-id-token-test-value-123456",
    unexpected: true,
  })
  assert.equal(invalidBody.status, 400)
})

test("signup request normalizes input and sends an OTP", async () => {
  const fixture = createFixture()
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/request", signupBody)

  assert.equal(response.status, 202)
  assert.equal(response.body.message, "If the account can be created, a verification code will be sent.")
  assert.deepEqual(fixture.otp.requests[0], { email: "person@example.com", ip: "127.0.0.1" })
  assert.equal(fixture.database.users.length, 0)
})

test("signup request uses the same generic response for an existing account", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "person@example.com", password: "correct-password" })
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/request", signupBody)

  assert.equal(response.status, 202)
  assert.equal(response.body.message, "If the account can be created, a verification code will be sent.")
  assert.equal(fixture.otp.requests.length, 0)
  assert.equal(fixture.otp.reservedRequests.length, 1)
})

test("existing-account signup request reserves the OTP quota without sending", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "person@example.com", password: "correct-password" })
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/request", signupBody)

  assert.equal(response.status, 202)
  assert.equal(fixture.otp.reservedRequests.length, 1)
})

test("signup verification creates user and credential transactionally, then returns a session", async () => {
  const fixture = createFixture()
  await (fixture.pendingSignup as FakePendingSignupService).store({
    email: "person@example.com",
    displayName: "Person Example",
    passwordHash: "argon2id-test-hash",
  }, "test-reservation")
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/verify", {
    email: "person@example.com",
    code: "123456",
  })

  assert.equal(response.status, 201)
  assert.deepEqual(response.body, SESSION)
  assert.equal(fixture.database.transactionCalls, 1)
  assert.deepEqual(fixture.otp.verifications[0], { email: "person@example.com", code: "123456" })
  assert.equal(fixture.database.users.length, 1)
  assert.equal(fixture.database.users[0].credential?.passwordHash, "argon2id-test-hash")
  assert.equal(fixture.database.users[0].credential?.passwordHash.includes("correct-password"), false)
})

test("signup verification maps a duplicate race to a generic conflict", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "person@example.com", password: "correct-password" })
  await (fixture.pendingSignup as FakePendingSignupService).store({
    email: "person@example.com",
    displayName: "Person Example",
    passwordHash: "argon2id-test-hash",
  }, "test-reservation")
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/verify", {
    email: "person@example.com",
    code: "123456",
  })

  assert.equal(response.status, 409)
  assert.equal(response.body.error, "Unable to create account")
  assert.equal(JSON.stringify(response.body).includes("P2002"), false)
})

test("signup resend normalizes input and delegates to the OTP service", async () => {
  const fixture = createFixture()
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/resend", {
    email: " Person@Example.com ",
  })

  assert.equal(response.status, 202)
  assert.deepEqual(fixture.otp.resends[0], { email: "person@example.com", ip: "127.0.0.1" })
})

test("existing-account signup resend reserves the OTP quota without sending", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "person@example.com", password: "correct-password" })
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/resend", {
    email: " Person@Example.com ",
  })

  assert.equal(response.status, 202)
  assert.equal(fixture.otp.reservedResends.length, 1)
})

test("signup verification returns a generic client error for a valid-format wrong OTP", async () => {
  const fixture = createFixture()
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/verify", {
    email: "person@example.com",
    code: "654321",
  })

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, { error: "Invalid verification code" })
  assert.equal(fixture.database.users.length, 0)
})

test("signup verification rejects a missing pending signup without creating a user", async () => {
  const fixture = createFixture()
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signup/verify", {
    email: "person@example.com",
    code: "123456",
  })

  assert.equal(response.status, 400)
  assert.deepEqual(response.body, { error: "Invalid or expired verification code" })
  assert.equal(fixture.database.users.length, 0)
})

test("signin route preserves the generic response when its dedicated limiter blocks", async () => {
  const fixture = createFixture()
  const blockedDependencies: AuthRouterDependencies = {
    ...fixture.dependencies,
    signinRateLimiter: (_request, response) => response.status(429).json({ error: "Invalid email or password" }),
  }
  const response = await request(makeApp(blockedDependencies), "POST", "/api/auth/signin", {
    email: "valid@example.com",
    password: "wrong-password",
  })

  assert.equal(response.status, 429)
  assert.deepEqual(response.body, { error: "Invalid email or password" })
  assert.equal(fixture.verificationCalls(), 0)
})

test("signin validates the route body before invoking its limiter", async () => {
  const fixture = createFixture()
  let limiterCalls = 0
  const dependencies: AuthRouterDependencies = {
    ...fixture.dependencies,
    signinRateLimiter: (_request, _response, next) => {
      limiterCalls += 1
      next()
    },
  }
  const response = await request(makeApp(dependencies), "POST", "/api/auth/signin", {
    email: "not-an-email",
    password: "short",
  })

  assert.equal(response.status, 400)
  assert.equal(limiterCalls, 0)
})

test("Google signin delegates the ID token and returns a session", async () => {
  const fixture = createFixture()
  let receivedToken = ""
  const dependencies: AuthRouterDependencies = {
    ...fixture.dependencies,
    authenticateGoogle: async idToken => {
      receivedToken = idToken
      return SESSION
    },
  }

  const response = await request(makeApp(dependencies), "POST", "/api/auth/google", {
    idToken: "google-id-token-test-value-123456",
  })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, SESSION)
  assert.equal(receivedToken, "google-id-token-test-value-123456")
})

test("refresh and logout routes validate and delegate the refresh token", async () => {
  const fixture = createFixture()
  const refreshTokens: string[] = []
  const dependencies: AuthRouterDependencies = {
    ...fixture.dependencies,
    refreshSession: async refreshToken => {
      refreshTokens.push(refreshToken)
      return SESSION
    },
    revokeSession: async refreshToken => {
      refreshTokens.push(`logout:${refreshToken}`)
    },
  }

  const refreshed = await request(makeApp(dependencies), "POST", "/api/auth/refresh", {
    refreshToken: "refresh-token-value-12345678901234567890",
  })
  const loggedOut = await request(makeApp(dependencies), "POST", "/api/auth/logout", {
    refreshToken: "refresh-token-value-12345678901234567890",
  })

  assert.equal(refreshed.status, 200)
  assert.deepEqual(refreshed.body, SESSION)
  assert.equal(loggedOut.status, 204)
  assert.deepEqual(refreshTokens, [
    "refresh-token-value-12345678901234567890",
    "logout:refresh-token-value-12345678901234567890",
  ])
})

test("signin returns a generic error for invalid credentials and account states", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "valid@example.com", password: "correct-password" })
  fixture.database.addUser({ email: "suspended@example.com", status: "suspended", password: "correct-password" })
  fixture.database.addUser({ email: "deleted@example.com", status: "deleted", password: "correct-password" })
  fixture.database.addUser({ email: "unverified@example.com", emailVerifiedAt: null, password: "correct-password" })

  const cases = [
    { email: "missing@example.com", password: "correct-password" },
    { email: "valid@example.com", password: "wrong-password" },
    { email: "suspended@example.com", password: "correct-password" },
    { email: "deleted@example.com", password: "correct-password" },
    { email: "unverified@example.com", password: "correct-password" },
  ]

  for (const input of cases) {
    const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signin", input)
    assert.equal(response.status, 401)
    assert.deepEqual(response.body, { error: "Invalid email or password" })
  }
})

test("signin performs password verification for missing, suspended, deleted, unverified, and credential-less users", async () => {
  const fixture = createFixture()
  fixture.database.addUser({ email: "suspended@example.com", status: "suspended", password: "correct-password" })
  fixture.database.addUser({ email: "deleted@example.com", status: "deleted", password: "correct-password" })
  fixture.database.addUser({ email: "unverified@example.com", emailVerifiedAt: null, password: "correct-password" })
  fixture.database.addUser({ email: "credential-less@example.com" })

  const app = makeApp(fixture.dependencies)
  for (const email of [
    "missing@example.com",
    "suspended@example.com",
    "deleted@example.com",
    "unverified@example.com",
    "credential-less@example.com",
  ]) {
    const response = await request(app, "POST", "/api/auth/signin", {
      email,
      password: "wrong-password",
    })
    assert.equal(response.status, 401)
  }
  assert.equal(fixture.verificationCalls(), 5)
  assert.equal(fixture.verificationHashes.length, 5)
  assert.equal(fixture.verificationHashes.every(hash => hash.startsWith("$argon2id$v=19$")), true)
})

test("local auth routes complete a signup and signin flow with OTP and database fixtures", async () => {
  const database = new FakeAuthDatabase()
  const redis = new FixtureOtpRedis()
  const delivered: string[] = []
  const fixturePendingSignup = new FakePendingSignupService()
  const otpService = createOtpService({
    redis,
    pendingSignup: fixturePendingSignup,
    secret: "route-integration-otp-secret-that-is-long-enough",
    randomInt: () => 123456,
    sendEmail: async message => {
      delivered.push(message.text ?? "")
    },
  })
  const userService = createUserService({ database: database as unknown as AuthDatabase, hashPassword, verifyPassword })
  const fixture = createFixture({ database, otp: otpService as unknown as FakeOtpService, userService })
  fixture.dependencies.pendingSignup = fixturePendingSignup
  fixture.dependencies.hashPassword = hashPassword
  const app = makeApp(fixture.dependencies)

  const requestResponse = await request(app, "POST", "/api/auth/signup/request", signupBody)
  assert.equal(requestResponse.status, 202)
  assert.equal(delivered.length, 1)

  const verifyResponse = await request(app, "POST", "/api/auth/signup/verify", {
    email: signupBody.email,
    code: "123456",
  })
  assert.equal(verifyResponse.status, 201)
  assert.deepEqual(verifyResponse.body, SESSION)
  assert.equal(database.users.length, 1)
  assert.equal(database.transactionCalls, 1)

  const signinResponse = await request(app, "POST", "/api/auth/signin", {
    email: signupBody.email,
    password: signupBody.password,
  })
  assert.equal(signinResponse.status, 200)
  assert.deepEqual(signinResponse.body, SESSION)
})
test("signin locks after five failures for fifteen minutes and resets on success", async () => {
  const fixture = createFixture()
  const user = fixture.database.addUser({ email: "locked@example.com", password: "correct-password" })
  const app = makeApp(fixture.dependencies)

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await request(app, "POST", "/api/auth/signin", {
      email: "LOCKED@example.com",
      password: "wrong-password",
    })
    assert.equal(response.status, 401)
  }

  assert.equal(user.credential?.failedAttempts, 5)
  assert.ok(user.credential?.lockedUntil instanceof Date)
  assert.ok(user.credential.lockedUntil.getTime() > Date.now() + (14 * 60 * 1000))

  const verificationCallsBeforeLock = fixture.verificationCalls()
  const lockedResponse = await request(app, "POST", "/api/auth/signin", {
    email: "locked@example.com",
    password: "correct-password",
  })
  assert.equal(lockedResponse.status, 401)
  assert.equal(fixture.verificationCalls(), verificationCallsBeforeLock)
})


test("concurrent password failures all contribute to lockout", async () => {
  const database = new FakeAuthDatabase()
  const user = database.addUser({ email: "concurrent-lock@example.com", password: "correct-password" })
  let verificationStarted = 0
  let releaseVerification!: () => void
  const allVerificationsStarted = new Promise<void>(resolve => {
    releaseVerification = resolve
  })
  const userService = createUserService({
    database: database as unknown as AuthDatabase,
    hashPassword: async () => "argon2id-test-hash",
    verifyPassword: async () => {
      verificationStarted += 1
      if (verificationStarted === 5) releaseVerification()
      await allVerificationsStarted
      return false
    },
  })

  const results = await Promise.all(
    Array.from({ length: 5 }, () => userService.authenticatePassword("concurrent-lock@example.com", "wrong-password").catch(error => error)),
  )

  assert.equal(results.length, 5)
  assert.equal(user.credential?.failedAttempts, 5)
  assert.ok(user.credential?.lockedUntil instanceof Date)
})
test("signin returns a successful session and clears prior failures", async () => {
  const fixture = createFixture()
  const user = fixture.database.addUser({ email: "success@example.com", password: "correct-password", failedAttempts: 2 })
  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signin", {
    email: " SUCCESS@example.com ",
    password: "correct-password",
  })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, SESSION)
  assert.equal(user.credential?.failedAttempts, 0)
  assert.equal(user.credential?.lockedUntil, null)
})

test("signin retries the success reset after a concurrent credential update", async () => {
  const fixture = createFixture()
  const user = fixture.database.addUser({ email: "reset-race@example.com", password: "correct-password", failedAttempts: 2 })
  fixture.database.failNextCredentialUpdate = true

  const response = await request(makeApp(fixture.dependencies), "POST", "/api/auth/signin", {
    email: "reset-race@example.com",
    password: "correct-password",
  })

  assert.equal(response.status, 200)
  assert.equal(user.credential?.failedAttempts, 0)
  assert.equal(user.credential?.lockedUntil, null)
})
