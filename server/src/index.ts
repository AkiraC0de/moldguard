import express from "express"
import cookieParser from "cookie-parser"
import cors from "cors"
import helmet from "helmet"
import { rateLimit } from "express-rate-limit"
import { RedisStore } from "rate-limit-redis"
import { prisma } from "./lib/prisma.js"
import { redisClient } from "./lib/redis.js"
import authRoutes from "./routes/authRoutes.js"
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js"
import { env } from "./config/env.js"

const app = express()

app.disable("x-powered-by")
app.use(helmet())
app.use(cors({
  credentials: true,
  origin: env.CORS_ORIGIN ?? false,
}))
app.use(express.json({ limit: "100kb" }))
app.use(express.urlencoded({ extended: false, limit: "20kb" }))
app.use(cookieParser())

const port = env.PORT
const SHUTDOWN_TIMEOUT_MS = 10_000

async function start() {
  await prisma.$queryRaw`SELECT 1`
  await redisClient.connect()
  await redisClient.ping()

  app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
    }),
  }))
  app.use("/api/auth", authRoutes)
  app.use(notFoundHandler)
  app.use(errorHandler)

  const server = app.listen(port)
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve)
    server.once("error", reject)
  })
  console.log("Backend successfully started at PORT: ", port)

  let shuttingDown = false
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      if (shuttingDown) return
      shuttingDown = true

      const timeout = setTimeout(() => {
        console.error("Server shutdown timed out")
        process.exit(1)
      }, SHUTDOWN_TIMEOUT_MS)

      server.close(async error => {
        if (error) console.error("Server shutdown failed", error.message)
        try {
          await prisma.$disconnect()
          await redisClient.quit()
          clearTimeout(timeout)
          process.exit(error ? 1 : 0)
        } catch (disconnectError) {
          clearTimeout(timeout)
          console.error(
            "Database shutdown failed",
            disconnectError instanceof Error ? disconnectError.message : "Unknown error",
          )
          process.exit(1)
        }
      })
    })
  }
}

start().catch(async error => {
  console.error(
    "Database connection failed",
    error instanceof Error ? error.message : "Unknown error",
  )
  await prisma.$disconnect()
  process.exit(1)
})

