import assert from "node:assert/strict"
import { test } from "node:test"
import type { NextFunction, Request, RequestHandler, Response } from "express"
import { AppError } from "../middleware/errorHandler.js"
import type { UserService } from "../services/userServices.js"
import type { SessionResponse } from "../services/auth/authTypes.js"
import { createAuthController, type AuthControllerDependencies } from "./authController.js"

const SESSION: SessionResponse = { accessToken: "access", refreshToken: "refresh" }

interface Fixture {
  deps: AuthControllerDependencies
  order: string[]
  quotaAction: () => string | null
}

function createFixture(allowed: boolean): Fixture {
  const order: string[] = []
  let action: string | null = null

  const dependencies: AuthControllerDependencies = {
    otpService: {
      requestSignupOtp: async () => { order.push("requestSignupOtp") },
      reserveSignupRequest: async () => { order.push("reserveSignupRequest") },
      verifySignupOtp: async () => "reservation",
      resendSignupOtp: async () => { order.push("resendSignupOtp") },
      reserveSignupResend: async () => { order.push("reserveSignupResend") },
    },
    userService: {
      findByEmail: async () => {
        order.push("findByEmail")
        return null
      },
    } as unknown as UserService,
    createSession: async () => SESSION,
    hashPassword: async () => {
      order.push("hashPassword")
      return "argon2id-test-hash"
    },
    consumeAuthQuota: async (quotaAction) => {
      order.push("consumeAuthQuota")
      action = quotaAction
      return allowed
    },
  }

  return { deps: dependencies, order, quotaAction: () => action }
}

function invoke(handler: RequestHandler, body: unknown): Promise<unknown> {
  return new Promise(resolve => {
    const request = {
      body,
      ip: "203.0.113.9",
      socket: { remoteAddress: "203.0.113.9" },
      get: () => undefined,
    } as unknown as Request
    const response = {
      status: () => response,
      json: () => response,
      send: () => response,
    } as unknown as Response
    const next: NextFunction = error => resolve(error)
    handler(request, response, next)
  })
}

const cases = [
  { name: "signup request", action: "signup", handler: (controller: ReturnType<typeof createAuthController>) => controller.requestSignup, body: { email: "person@example.com", displayName: "Person", password: "correct-password" } },
  { name: "signup resend", action: "signup-resend", handler: (controller: ReturnType<typeof createAuthController>) => controller.resendSignup, body: { email: "person@example.com" } },
  { name: "password reset request", action: "password-reset", handler: (controller: ReturnType<typeof createAuthController>) => controller.requestPasswordReset, body: { email: "person@example.com" } },
] as const

for (const testCase of cases) {
  test(`${testCase.name} spends quota before account lookup and password hashing`, async () => {
    const fixture = createFixture(false)
    const error = await invoke(testCase.handler(createAuthController(fixture.deps)), testCase.body)

    assert.ok(error instanceof AppError)
    assert.equal(error.statusCode, 429)
    assert.equal(fixture.quotaAction(), testCase.action)
    assert.deepEqual(fixture.order, ["consumeAuthQuota"])
  })
}
