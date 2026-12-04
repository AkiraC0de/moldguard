import { createHash } from "node:crypto"
import { rateLimit, ipKeyGenerator, type RateLimitRequestHandler } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import type { Request, RequestHandler, Response } from "express"
import { redisClient } from "./redis.js"

const WINDOW_MS = 15 * 60 * 1000
const REQUEST_LIMIT = 300
const SENSOR_WINDOW_MS = 15 * 60 * 1000
// The app polls every 6s per pod, so three pods use 450 requests per window.
// 2400 also covers larger homes without letting one account hammer the simulator.
const SENSOR_REQUEST_LIMIT = 2400
const SIGNIN_WINDOW_MS = 15 * 60 * 1000
const SIGNIN_IP_LIMIT = 20
const SIGNIN_EMAIL_LIMIT = 5
export const SIGNIN_RATE_LIMIT_MESSAGE = "Invalid email or password"
const GOOGLE_LINK_LIMIT = 10

export type AuthQuotaAction = "signup" | "signup-resend" | "password-reset"

export interface AuthQuotaIdentity {
  ip: string
  email: string
}

export type AuthQuotaConsumer = (
  action: AuthQuotaAction,
  identity: AuthQuotaIdentity,
) => Promise<boolean>

export const AUTH_QUOTA_WINDOW_MS = 15 * 60 * 1000
export const AUTH_QUOTA_LIMITS: Record<AuthQuotaAction, { ip: number; email: number }> = {
  signup: { ip: 20, email: 5 },
  "signup-resend": { ip: 20, email: 5 },
  "password-reset": { ip: 20, email: 5 },
}

// Counter used before Argon2 hashing or account lookups run. The OTP service
// keeps its own, stricter send quotas; this gate only bounds the expensive work
// an unauthenticated caller can trigger.
const AUTH_QUOTA_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
if tonumber(current) > tonumber(ARGV[1]) then
  return 0
end
return 1
`

export interface AuthQuotaRedisClient {
  readonly isOpen: boolean
  eval(
    script: string,
    options: { keys: string[]; arguments: string[] },
  ): Promise<unknown>
}

function quotaKey(action: AuthQuotaAction, scope: "ip" | "email", value: string): string {
  const digest = createHash("sha256").update(value, "utf8").digest("hex")
  return `auth:quota:${action}:${scope}:${digest}`
}

export function createAuthQuotaConsumer(redis: AuthQuotaRedisClient = redisClient): AuthQuotaConsumer {
  async function consumeCounter(key: string, limit: number): Promise<boolean> {
    if (!redis.isOpen) return true
    try {
      const result = await redis.eval(AUTH_QUOTA_SCRIPT, {
        keys: [key],
        arguments: [String(limit), String(AUTH_QUOTA_WINDOW_MS)],
      })
      return Number(result) === 1
    } catch {
      // Rate limiting is a guard on expensive work, not authentication itself.
      // If the counter backend is unavailable the request path stays available.
      return true
    }
  }

  return async (action, identity) => {
    const limits = AUTH_QUOTA_LIMITS[action]
    const ip = identity.ip.trim() || "unknown"
    const email = identity.email.trim().toLowerCase()
    if (!(await consumeCounter(quotaKey(action, "ip", ip), limits.ip))) return false
    if (email.length > 0 && !(await consumeCounter(quotaKey(action, "email", email), limits.email))) {
      return false
    }
    return true
  }
}

export const consumeAuthActionQuota: AuthQuotaConsumer = createAuthQuotaConsumer()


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

export const SENSOR_RATE_LIMIT = {
  windowMs: SENSOR_WINDOW_MS,
  limit: SENSOR_REQUEST_LIMIT,
} as const

// Authenticated traffic is budgeted per user, not per IP: several pods behind one
// household IP must not exhaust a shared auth bucket, and one account cannot hide
// behind a shared IP. Anonymous requests were already rejected by authenticate.
export function sensorRateLimitKey(request: { auth?: { userId?: string }; ip?: string }): string {
  const userId = request.auth?.userId?.trim()
  return userId ? `user:${userId}` : `ip:${ipKeyGenerator(request.ip ?? "unknown")}`
}

export function createSensorRateLimiter(): RequestHandler {
  return rateLimit({
    windowMs: SENSOR_WINDOW_MS,
    limit: SENSOR_REQUEST_LIMIT,
    standardHeaders: false,
    legacyHeaders: false,
    keyGenerator: sensorRateLimitKey,
    store: createRedisStore("sensor:"),
    handler: (_request, response) => {
      response.status(429).json({ error: "Too many sensor requests" })
    },
  })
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