import assert from "node:assert/strict"
import { test } from "node:test"
import jwt from "jsonwebtoken"
import { hashPassword, verifyPassword } from "./passwordService.js"
import {
  createAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from "./tokenService.js"
import { ACCESS_TOKEN_TTL_SECONDS, JWT_AUDIENCE, JWT_ISSUER } from "../../config/auth.js"
import { env } from "../../config/env.js"

test("hashPassword creates an Argon2id hash that is not plaintext", async () => {
  const password = "correct horse battery staple"
  const hash = await hashPassword(password)

  assert.notEqual(hash, password)
  assert.match(hash, /^\$argon2id\$/)
})

test("verifyPassword accepts the original password and rejects another", async () => {
  const hash = await hashPassword("correct horse battery staple")

  assert.equal(await verifyPassword(hash, "correct horse battery staple"), true)
  assert.equal(await verifyPassword(hash, "not the password"), false)
})

test("createAccessToken emits a 15-minute JWT with fixed claims", () => {
  const token = createAccessToken("user-123")
  const payload = jwt.decode(token)

  assert.notEqual(payload, null)
  assert.notEqual(typeof payload, "string")
  if (payload === null || typeof payload === "string") throw new Error("JWT did not decode to claims")

  assert.equal(payload.sub, "user-123")
  assert.equal(payload.iss, JWT_ISSUER)
  assert.equal(payload.aud, JWT_AUDIENCE)
  assert.equal(payload.exp! - payload.iat!, ACCESS_TOKEN_TTL_SECONDS)
  assert.deepEqual(verifyAccessToken(token), {
    sub: "user-123",
    iat: payload.iat,
    exp: payload.exp,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
  })
})

test("verifyAccessToken rejects a token with the wrong issuer or audience", () => {
  const wrongIssuer = jwt.sign({}, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: "user-123",
    issuer: "wrong-issuer",
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  })
  const wrongAudience = jwt.sign({}, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: "user-123",
    issuer: JWT_ISSUER,
    audience: "wrong-audience",
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  })

  assert.throws(() => verifyAccessToken(wrongIssuer), /Invalid access token/)
  assert.throws(() => verifyAccessToken(wrongAudience), /Invalid access token/)
})

test("refresh tokens are opaque, random, and stored as SHA-256 hashes", () => {
  const first = generateRefreshToken()
  const second = generateRefreshToken()

  assert.notEqual(first, second)
  assert.match(first, /^[A-Za-z0-9_-]+$/)
  assert.notEqual(Buffer.from(hashRefreshToken(first)).toString("base64url"), first)
  assert.equal(hashRefreshToken(first).length, 32)
  assert.deepEqual(hashRefreshToken(first), hashRefreshToken(first))
})
