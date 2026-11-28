import type { NextFunction, Request, RequestHandler } from "express"
import { AppError } from "../middleware/errorHandler.js"
import {
  AccountConflictError,
  InvalidCredentialsError,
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
} from "../validations/authValidations.js"
import { refreshSession, revokeSession } from "../services/auth/sessionService.js"

export interface AuthOtpService {
  requestSignupOtp(email: string, ip: string): Promise<void>
  reserveSignupRequest(email: string, ip: string): Promise<void>
  verifySignupOtp(email: string, code: string): Promise<void>
  resendSignupOtp(email: string, ip: string): Promise<void>
  reserveSignupResend(email: string, ip: string): Promise<void>
}

export interface AuthControllerDependencies {
  otpService: AuthOtpService
  userService: UserService
  createSession(userId: string, metadata: SessionMetadata): Promise<SessionResponse>
  authenticateGoogle?(idToken: string, metadata: SessionMetadata): Promise<SessionResponse>
  refreshSession?(refreshToken: string, metadata: SessionMetadata): Promise<SessionResponse>
  revokeSession?(refreshToken: string): Promise<void>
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
  const requestSignup: RequestHandler = (request, response, next) => {
    const input = request.body as SignupRequestInput
    run(async () => {
      const existingUser = await dependencies.userService.findByEmail(input.email)
      if (existingUser === null) {
        await dependencies.otpService.requestSignupOtp(input.email, clientIp(request))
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
      await dependencies.otpService.verifySignupOtp(input.email, input.code)
      const user = await dependencies.userService.createVerifiedUser({
        email: input.email,
        displayName: input.displayName,
        password: input.password,
      })
      const session = await dependencies.createSession(user.id, sessionMetadata(request))
      response.status(201).json(session)
    }, next)
  }

  const resendSignup: RequestHandler = (request, response, next) => {
    const input = request.body as SignupResendInput
    run(async () => {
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

  return { requestSignup, verifySignup, resendSignup, signin, google, refresh, logout }
}
