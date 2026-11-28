import express, { type RequestHandler } from "express"
import { createAuthController, type AuthControllerDependencies } from "../controllers/authController.js"
import { requestSignupOtp, reserveSignupRequest, reserveSignupResend, resendSignupOtp, verifySignupOtp } from "../services/auth/otpService.js"
import { createSession } from "../services/auth/sessionService.js"
import { authenticateGoogle } from "../services/auth/googleAuthService.js"
import { createUserService } from "../services/userServices.js"
import { createSigninRateLimiter } from "../lib/rateLimiter.js"
import {
  signupRequestSchema,
  signupResendSchema,
  signupVerifySchema,
  signinSchema,
  googleSchema,
  refreshSchema,
  logoutSchema,
  passwordResetRequestSchema,
  passwordResetConfirmSchema,
  passwordResetSaveSchema,
} from "../validations/authValidations.js"
import { validateBody } from "../middleware/validate.js"

export interface AuthRouterDependencies extends AuthControllerDependencies {
  signinRateLimiter: RequestHandler
}

function createDefaultDependencies(): AuthRouterDependencies {
  return {
    otpService: {
      requestSignupOtp,
      reserveSignupRequest,
      verifySignupOtp,
      resendSignupOtp,
      reserveSignupResend,
    },
    userService: createUserService(),
    createSession,
    authenticateGoogle,
    signinRateLimiter: createSigninRateLimiter(),
  }
}

export function createAuthRouter(dependencies: AuthRouterDependencies = createDefaultDependencies()) {
  const router = express.Router()
  const controller = createAuthController(dependencies)

  router.post("/signup/request", validateBody(signupRequestSchema), controller.requestSignup)
  router.post("/signup/verify", validateBody(signupVerifySchema), controller.verifySignup)
  router.post("/signup/resend", validateBody(signupResendSchema), controller.resendSignup)
  router.post("/signin", validateBody(signinSchema), dependencies.signinRateLimiter, controller.signin)
  router.post("/google", validateBody(googleSchema), controller.google)
  router.post("/refresh", validateBody(refreshSchema), controller.refresh)
  router.post("/logout", validateBody(logoutSchema), controller.logout)
  router.post("/password-reset/request", validateBody(passwordResetRequestSchema), controller.requestPasswordReset)
  router.post("/password-reset/verify", validateBody(passwordResetConfirmSchema), controller.verifyPasswordReset)
  router.post("/password-reset/confirm", validateBody(passwordResetSaveSchema), controller.savePasswordReset)

  return router
}

export function createDefaultAuthRouter(): ReturnType<typeof createAuthRouter> {
  return createAuthRouter(createDefaultDependencies())
}

export default createDefaultAuthRouter