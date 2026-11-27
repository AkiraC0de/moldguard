import { createHash, randomBytes } from "node:crypto"
import jwt from "jsonwebtoken"
import { env } from "../../config/env.js"
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  REFRESH_TOKEN_TTL_SECONDS,
} from "../../config/auth.js"
import type { AccessTokenClaims } from "./authTypes.js"
import { AuthenticationError } from "./authTypes.js"

const REFRESH_TOKEN_BYTES = 32

export function hashRefreshToken(refreshToken: string): Uint8Array<ArrayBuffer> {
  const digest = createHash("sha256").update(refreshToken, "utf8").digest()
  return new Uint8Array(digest) as Uint8Array<ArrayBuffer>
}

export function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url")
}

export function getRefreshTokenExpiry(now = new Date()): Date {
  return new Date(now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000)
}

export function createAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: userId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  })
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    })

    if (
      typeof payload !== "object" ||
      typeof payload.sub !== "string" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number" ||
      payload.iss !== JWT_ISSUER ||
      payload.aud !== JWT_AUDIENCE
    ) {
      throw new Error("Invalid access-token claims")
    }

    return {
      sub: payload.sub,
      iat: payload.iat,
      exp: payload.exp,
      iss: payload.iss,
      aud: payload.aud,
    }
  } catch {
    throw new AuthenticationError("Invalid access token")
  }
}
