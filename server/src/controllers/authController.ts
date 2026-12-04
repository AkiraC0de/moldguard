import type { NextFunction, Request, RequestHandler } from "express"
import { AppError } from "../middleware/errorHandler.js"
import {
  AccountConflictError,
  InvalidCredentialsError,
  InvalidCurrentPasswordError,
  type UserService,
} from "../services/userServices.js"
import { OtpError } from "../services/auth/otpService.js"
import type { SessionMetadata, SessionResponse } from "../services/auth/authTypes.js"
import { AuthenticationError } from "../services/auth/authTypes.js"
import type {
  SignupRequestInput,
  SignupResendInput,
  SignupVerifyInput,
  SigninInput,
  GoogleInput,
  RefreshInput,
  PasswordResetRequestInput,
  PasswordResetConfirmInput,
  PasswordResetSaveInput,
  GoogleLinkInput,
  GoogleUnlinkInput,
} from "../validations/authValidations.js"
import { refreshSession, revokeSession } from "../services/auth/sessionService.js"
import { requestPasswordResetOtp, reservePasswordResetRequest, verifyPasswordResetOtp } from "../services/auth/otpService.js"
import { createPasswordResetTokenService } from "../services/auth/passwordResetTokenService.js"
import { hashPassword } from "../services/auth/passwordService.js"
import { redisClient } from "../lib/redis.js"
import { consumeAuthActionQuota, type AuthQuotaConsumer } from "../lib/rateLimiter.js"
import { defaultGoogleAccountLinkService } from "../services/auth/googleAccountLinkService.js"
import { pendingSignupService, type PendingSignupInput } from "../services/auth/pendingSignupService.js"
import type { PendingSignupService } from "../services/auth/pendingSignupService.js"
import { profileService, type UserProfile } from "../services/profileService.js"

interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}

export interface AuthOtpService {
  requestSignupOtp(email: string, ip: string, pendingInput?: PendingSignupInput): Promise<void>
  reserveSignupRequest(email: string, ip: string): Promise<void>
  verifySignupOtp(email: string, code: string): Promise<string>
  resendSignupOtp(email: string, ip: string): Promise<void>
  reserveSignupResend(email: string, ip: string): Promise<void>
}

export interface AuthControllerDependencies {
  otpService: AuthOtpService
  userService: UserService
  pendingSignup?: PendingSignupService
  hashPassword?: (password: string) => Promise<string>
  createSession(userId: string, metadata: SessionMetadata): Promise<SessionResponse>
  authenticateGoogle?(idToken: string, metadata: SessionMetadata): Promise<SessionResponse>
  refreshSession?(refreshToken: string, metadata: SessionMetadata): Promise<SessionResponse>
  revokeSession?(refreshToken: string): Promise<void>
  requestPasswordResetOtp?(email: string, ip: string): Promise<void>
  reservePasswordResetRequest?(email: string, ip: string): Promise<void>
  verifyPasswordResetOtp?(email: string, code: string): Promise<void>
  createPasswordResetToken?(userId: string): Promise<string>
  consumePasswordResetToken?(token: string): Promise<{ userId: string }>
  linkGoogleAccount?(userId: string, idToken: string, currentPassword: string): Promise<void>
  unlinkGoogleAccount?(userId: string, currentPassword: string): Promise<void>
  getProfile?(userId: string): Promise<UserProfile | null>
  consumeAuthQuota?: AuthQuotaConsumer
}

function clientIp(request: Request): string {
  return request.ip || request.socket.remoteAddress || "unknown"
}

function sessionMetadata(request: Request): SessionMetadata {
  return {
    userAgent: request.get("user-agent") ?? undefined,
    ipAddress: request.ip ?? request.socket.remoteAddress ?? undefined,
  }
}

function mapControllerError(error: unknown): unknown {
  if (error instanceof AccountConflictError) {
    return new AppError(409, error.message)
  }
  if (error instanceof InvalidCredentialsError) {
    return new AppError(401, error.message)
  }
  if (error instanceof InvalidCurrentPasswordError) {
    return new AppError(401, error.message)
  }
  if (error instanceof AuthenticationError) {
    return new AppError(401, "Authentication failed")
  }
  if (error instanceof OtpError) {
    const status = error.kind === "cooldown" || error.kind === "rate_limited" ? 429 : 400
    return new AppError(status, error.message)
  }
  return error
}

function run<T>(operation: () => Promise<T>, next: NextFunction): void {
  operation().catch(error => next(mapControllerError(error)))
}

export function createAuthController(dependencies: AuthControllerDependencies) {
  const signupPending = dependencies.pendingSignup ?? pendingSignupService
  const signupHashPassword = dependencies.hashPassword ?? hashPassword
  const consumeQuota = dependencies.consumeAuthQuota ?? consumeAuthActionQuota

  function assertWithinQuota(action: "signup" | "signup-resend" | "password-reset", request: Request, email: string): Promise<boolean> {
    return consumeQuota(action, { ip: clientIp(request), email })
  }

  const requestSignup: RequestHandler = (request, response, next) => {
    const input = request.body as SignupRequestInput
    run(async () => {
      if (!(await assertWithinQuota("signup", request, input.email))) {
        throw new AppError(429, "Too many requests. Please try again later.")
      }
      const existingUser = await dependencies.userService.findByEmail(input.email)
      if (existingUser === null) {
        await dependencies.otpService.requestSignupOtp(input.email, clientIp(request), {
          email: input.email,
          displayName: input.displayName,
          passwordHash: await signupHashPassword(input.password),
        })
      } else {
        await dependencies.otpService.reserveSignupRequest(input.email, clientIp(request))
      }
      response.status(202).json({
        message: "If the account can be created, a verification code will be sent.",
      })
    }, next)
  }

  const verifySignup: RequestHandler = (request, response, next) => {
    const input = request.body as SignupVerifyInput
    run(async () => {
      const reservationId = await dependencies.otpService.verifySignupOtp(input.email, input.code)
      const pending = await signupPending.get(input.email)
      if (pending === null || pending.reservationId !== reservationId) throw new OtpError("expired", "Invalid or expired verification code")
      const user = await dependencies.userService.createVerifiedUserFromHash(pending)
      await signupPending.deleteIfReservationMatches(input.email, pending.reservationId)
      const session = await dependencies.createSession(user.id, sessionMetadata(request))
      response.status(201).json(session)
    }, next)
  }

  const resendSignup: RequestHandler = (request, response, next) => {
    const input = request.body as SignupResendInput
    run(async () => {
      if (!(await assertWithinQuota("signup-resend", request, input.email))) {
        throw new AppError(429, "Too many requests. Please try again later.")
      }
      const existingUser = await dependencies.userService.findByEmail(input.email)
      if (existingUser === null) {
        await dependencies.otpService.resendSignupOtp(input.email, clientIp(request))
      } else {
        await dependencies.otpService.reserveSignupResend(input.email, clientIp(request))
      }
      response.status(202).json({
        message: "If the account can be created, a verification code will be sent.",
      })
    }, next)
  }

  const signin: RequestHandler = (request, response, next) => {
    const input = request.body as SigninInput
    run(async () => {
      const user = await dependencies.userService.authenticatePassword(input.email, input.password)
      const session = await dependencies.createSession(user.id, sessionMetadata(request))
      response.status(200).json(session)
    }, next)
  }

  const google: RequestHandler = (request, response, next) => {
    const input = request.body as GoogleInput
    run(async () => {
      if (!dependencies.authenticateGoogle) throw new AuthenticationError("Google authentication is unavailable")
      const session = await dependencies.authenticateGoogle(input.idToken, sessionMetadata(request))
      response.status(200).json(session)
    }, next)
  }

  const refresh: RequestHandler = (request, response, next) => {
    const input = request.body as RefreshInput
    run(async () => {
      const session = await (dependencies.refreshSession ?? refreshSession)(input.refreshToken, sessionMetadata(request))
      response.status(200).json(session)
    }, next)
  }

  const logout: RequestHandler = (request, response, next) => {
    const input = request.body as RefreshInput
    run(async () => {
      await (dependencies.revokeSession ?? revokeSession)(input.refreshToken)
      response.status(204).send()
    }, next)
  }

  const changePassword: RequestHandler = (request, response, next) => {
    const input = request.body as ChangePasswordInput
    run(async () => {
      const userId = request.auth?.userId
      if (!userId) throw new AuthenticationError("Authentication required")
      await dependencies.userService.changePassword(userId, input.currentPassword, input.newPassword)
      response.status(200).json({ message: "Password changed. Please sign in again." })
    }, next)
  }

  const requestPasswordReset: RequestHandler = (request, response, next) => {
    const input = request.body as PasswordResetRequestInput
    run(async () => {
      if (!(await assertWithinQuota("password-reset", request, input.email))) {
        throw new AppError(429, "Too many requests. Please try again later.")
      }
      const user = await dependencies.userService.findByEmail(input.email)
      if (user?.status === "active" && user.emailVerifiedAt !== null) {
        await (dependencies.requestPasswordResetOtp ?? requestPasswordResetOtp)(input.email, clientIp(request))
      } else {
        await (dependencies.reservePasswordResetRequest ?? reservePasswordResetRequest)(input.email, clientIp(request))
      }
      response.status(202).json({ message: "If we found your account, we sent a reset code to your email. Don't see it? Check spam." })
    }, next)
  }

  const verifyPasswordReset: RequestHandler = (request, response, next) => {
    const input = request.body as PasswordResetConfirmInput
    run(async () => {
      await (dependencies.verifyPasswordResetOtp ?? verifyPasswordResetOtp)(input.email, input.code)
      const user = await dependencies.userService.findByEmail(input.email)
      if (user === null || user.status !== "active" || user.emailVerifiedAt === null) {
        throw new AuthenticationError("Invalid password reset")
      }
      const resetToken = await (dependencies.createPasswordResetToken ?? defaultPasswordResetTokenService.createResetToken)(user.id)
      response.status(200).json({ resetToken })
    }, next)
  }

  const savePasswordReset: RequestHandler = (request, response, next) => {
    const input = request.body as PasswordResetSaveInput
    run(async () => {
      const reset = await (dependencies.consumePasswordResetToken ?? defaultPasswordResetTokenService.consumeResetToken)(input.resetToken)
      await dependencies.userService.resetPasswordById(reset.userId, input.newPassword)
      response.status(200).json({ message: "Password reset successful. Please sign in again." })
    }, next)
  }

  const linkGoogle: RequestHandler = (request, response, next) => {
    const input = request.body as GoogleLinkInput
    run(async () => {
      const userId = request.auth?.userId
      if (!userId) throw new AuthenticationError("Authentication required")
      await (dependencies.linkGoogleAccount ?? defaultGoogleAccountLinkService.linkGoogleAccount)(userId, input.idToken, input.currentPassword)
      response.status(204).send()
    }, next)
  }

  const unlinkGoogle: RequestHandler = (request, response, next) => {
    const input = request.body as GoogleUnlinkInput
    run(async () => {
      const userId = request.auth?.userId
      if (!userId) throw new AuthenticationError("Authentication required")
      await (dependencies.unlinkGoogleAccount ?? defaultGoogleAccountLinkService.unlinkGoogleAccount)(userId, input.currentPassword)
      response.status(204).send()
    }, next)
  }

  const me: RequestHandler = (request, response, next) => {
    run(async () => {
      const userId = request.auth?.userId
      if (!userId) throw new AuthenticationError("Authentication required")
      const profile = await (dependencies.getProfile ?? profileService.getProfile)(userId)
      if (profile === null) throw new AppError(404, "User not found")
      response.status(200).json({
        user: {
          id: profile.id,
          email: profile.email,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
        },
      })
    }, next)
  }

  return { requestSignup, verifySignup, resendSignup, signin, google, refresh, logout, changePassword, requestPasswordReset, verifyPasswordReset, savePasswordReset, linkGoogle, unlinkGoogle, me }
}

const defaultPasswordResetTokenService = createPasswordResetTokenService({ redis: redisClient })
