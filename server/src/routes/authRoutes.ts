import express, { type RequestHandler } from "express"
import { z } from "zod"
import { createAuthController, type AuthControllerDependencies } from "../controllers/authController.js"
import { createOtpService } from "../services/auth/otpService.js"
import { createSession } from "../services/auth/sessionService.js"
import { authenticateGoogle } from "../services/auth/googleAuthService.js"
import { createUserService } from "../services/userServices.js"
import { createGoogleLinkRateLimiter, createSigninRateLimiter } from "../lib/rateLimiter.js"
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
  googleLinkSchema,
  googleUnlinkSchema,
} from "../validations/authValidations.js"
import { validateBody } from "../middleware/validate.js"
import { authenticate } from "../middleware/authenticate.js"
import { pendingSignupService } from "../services/auth/pendingSignupService.js"

const defaultOtpService = createOtpService({ pendingSignup: pendingSignupService })

// Kept local to the route module: the shared validation barrel is owned by the
// existing auth schemas. Strict parsing still applies, and passwords are never
// trimmed or normalized.
const changePasswordSchema = z.strictObject({
  currentPassword: z.string()
    .min(8, { error: "Current password must be at least 8 characters" })
    .max(128, { error: "Current password is too long" }),
  newPassword: z.string()
    .min(8, { error: "Password must be at least 8 characters" })
    .max(128, { error: "Password is too long" }),
})

export interface AuthRouterDependencies extends AuthControllerDependencies {
  signinRateLimiter: RequestHandler
  googleLinkRateLimiter?: RequestHandler
}

function createDefaultDependencies(): AuthRouterDependencies {
  return {
    otpService: {
      requestSignupOtp: defaultOtpService.requestSignupOtp,
      reserveSignupRequest: defaultOtpService.reserveSignupRequest,
      verifySignupOtp: defaultOtpService.verifySignupOtp,
      resendSignupOtp: defaultOtpService.resendSignupOtp,
      reserveSignupResend: defaultOtpService.reserveSignupResend,
    },
    userService: createUserService(),
    pendingSignup: pendingSignupService,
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
  router.post("/change-password", validateBody(changePasswordSchema), authenticate, controller.changePassword)
  router.post("/password-reset/request", validateBody(passwordResetRequestSchema), controller.requestPasswordReset)
  router.post("/password-reset/verify", validateBody(passwordResetConfirmSchema), controller.verifyPasswordReset)
  router.post("/password-reset/confirm", validateBody(passwordResetSaveSchema), controller.savePasswordReset)
  const googleLinkRateLimiter = dependencies.googleLinkRateLimiter ?? createGoogleLinkRateLimiter()
  router.post("/google/link", validateBody(googleLinkSchema), authenticate, googleLinkRateLimiter, controller.linkGoogle)
  router.post("/google/unlink", validateBody(googleUnlinkSchema), authenticate, googleLinkRateLimiter, controller.unlinkGoogle)
  router.get("/me", authenticate, controller.me)

  return router
}

export function createDefaultAuthRouter(): ReturnType<typeof createAuthRouter> {
  return createAuthRouter(createDefaultDependencies())
}

export default createDefaultAuthRouter