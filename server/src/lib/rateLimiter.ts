import { rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import { redisClient } from "./redis.js"

const WINDOW_MS = 15 * 60 * 1000
const REQUEST_LIMIT = 300

export function createRateLimiter() {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit: REQUEST_LIMIT,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
    }),
  })
}