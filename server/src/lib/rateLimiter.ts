import { createHash } from "node:crypto"
import { rateLimit, ipKeyGenerator, type RateLimitRequestHandler } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import type { Request, RequestHandler, Response } from "express"
import { redisClient } from "./redis.js"

const WINDOW_MS = 15 * 60 * 1000
const REQUEST_LIMIT = 300
const SIGNIN_WINDOW_MS = 15 * 60 * 1000
const SIGNIN_IP_LIMIT = 20
const SIGNIN_EMAIL_LIMIT = 5
export const SIGNIN_RATE_LIMIT_MESSAGE = "Invalid email or password"
const GOOGLE_LINK_LIMIT = 10

function createRedisStore(prefix: string): RedisStore {
  return new RedisStore({
    prefix,
    sendCommand: (...args) => redisClient.sendCommand(args),
  })
}

function genericSigninLimitHandler(_request: Request, response: Response): void {
  response.status(429).json({ error: SIGNIN_RATE_LIMIT_MESSAGE })
}

function createSigninIpLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: SIGNIN_WINDOW_MS,
    limit: SIGNIN_IP_LIMIT,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: request => ipKeyGenerator(request.ip ?? "unknown"),
    store: createRedisStore("auth:signin:ip:"),
    handler: genericSigninLimitHandler,
  })
}

function createSigninEmailLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: SIGNIN_WINDOW_MS,
    limit: SIGNIN_EMAIL_LIMIT,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: request => createHash("sha256")
      .update(String(request.body?.email ?? "").trim().toLowerCase(), "utf8")
      .digest("hex"),
    store: createRedisStore("auth:signin:email:"),
    handler: genericSigninLimitHandler,
  })
}

export function createSigninRateLimiter(): RequestHandler {
  let ipLimiter: RateLimitRequestHandler | undefined
  let emailLimiter: RateLimitRequestHandler | undefined

  return (request, response, next) => {
    ipLimiter ??= createSigninIpLimiter()
    emailLimiter ??= createSigninEmailLimiter()
    ipLimiter(request, response, error => {
      if (error !== undefined) {
        next(error)
        return
      }
      emailLimiter!(request, response, next)
    })
  }
}

export function createGoogleLinkRateLimiter(): RequestHandler {
  let limiter: RateLimitRequestHandler | undefined

  return (request, response, next) => {
    limiter ??= rateLimit({
      windowMs: SIGNIN_WINDOW_MS,
      limit: GOOGLE_LINK_LIMIT,
      standardHeaders: false,
      legacyHeaders: false,
      skipSuccessfulRequests: true,
      keyGenerator: currentRequest => `${ipKeyGenerator(currentRequest.ip ?? "unknown")}:${currentRequest.auth?.userId ?? "anonymous"}`,
      store: createRedisStore("auth:google-link:"),
      handler: (_request, currentResponse) => currentResponse.status(429).json({ error: "Authentication temporarily unavailable" }),
    })
    limiter(request, response, next)
  }
}

export function createRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: REQUEST_LIMIT,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: createRedisStore("rl:"),
  })
}