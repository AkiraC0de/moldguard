import assert from "node:assert/strict"
import { test } from "node:test"
import type { NextFunction, Request, Response } from "express"
import { AppError } from "./errorHandler.js"
import { authenticate } from "./authenticate.js"
import { createAccessToken } from "../services/auth/tokenService.js"

function runMiddleware(authorization?: string) {
  const request = { get: () => authorization } as unknown as Request
  let nextError: unknown
  let nextCalled = false
  const next: NextFunction = error => {
    nextCalled = true
    nextError = error
  }

  authenticate(request, {} as Response, next)
  return { request, nextCalled, nextError }
}

test("authenticate rejects a missing authorization header", () => {
  const result = runMiddleware()
  assert.equal(result.nextCalled, true)
  assert.ok(result.nextError instanceof AppError)
  assert.equal((result.nextError as AppError).statusCode, 401)
})

test("authenticate rejects malformed and invalid bearer tokens", () => {
  for (const authorization of ["Basic token", "Bearer", "Bearer invalid token"]) {
    const result = runMiddleware(authorization)
    assert.equal(result.nextCalled, true)
    assert.ok(result.nextError instanceof AppError)
    assert.equal((result.nextError as AppError).statusCode, 401)
  }
})

test("authenticate attaches the user ID from a valid access token", () => {
  const result = runMiddleware(`Bearer ${createAccessToken("user-1")}`)
  assert.equal(result.nextCalled, true)
  assert.equal(result.nextError, undefined)
  assert.deepEqual((result.request as Request & { auth?: { userId: string } }).auth, { userId: "user-1" })
})
