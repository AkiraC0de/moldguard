import express from "express"
import { createAuthController, type AuthControllerDependencies } from "../controllers/authController.js"
import { requestSignupOtp, resendSignupOtp, verifySignupOtp } from "../services/auth/otpService.js"
import { createSession } from "../services/auth/sessionService.js"
import { createUserService } from "../services/userServices.js"
import {
  signupRequestSchema,
  signupResendSchema,
  signupVerifySchema,
  signinSchema,
} from "../validations/authValidations.js"
import { validateBody } from "../middleware/validate.js"

export interface AuthRouterDependencies extends AuthControllerDependencies {}

const defaultDependencies: AuthRouterDependencies = {
  otpService: { requestSignupOtp, verifySignupOtp, resendSignupOtp },
  userService: createUserService(),
  createSession,
}

export function createAuthRouter(dependencies: AuthRouterDependencies = defaultDependencies) {
  const router = express.Router()
  const controller = createAuthController(dependencies)

  router.post("/signup/request", validateBody(signupRequestSchema), controller.requestSignup)
  router.post("/signup/verify", validateBody(signupVerifySchema), controller.verifySignup)
  router.post("/signup/resend", validateBody(signupResendSchema), controller.resendSignup)
  router.post("/signin", validateBody(signinSchema), controller.signin)

  return router
}

const authRoutes = createAuthRouter()

export default authRoutes

