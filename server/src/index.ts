import { createApp } from "./app.js"
import { env } from "./config/env.js"
import { prisma } from "./lib/prisma.js"
import { createRateLimiter } from "./lib/rateLimiter.js"
import { redisClient } from "./lib/redis.js"

const SHUTDOWN_TIMEOUT_MS = 10_000

async function listen() {
  const server = createApp(createRateLimiter()).listen(env.PORT)

  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve)
    server.once("error", reject)
  })

  return server
}

async function disconnectServices() {
  const results = await Promise.allSettled([
    prisma.$disconnect(),
    redisClient.isOpen ? redisClient.quit() : Promise.resolve(),
  ])
  const failures = results.filter(result => result.status === "rejected")

  if (failures.length > 0) {
    throw new AggregateError(
      failures.map(result => result.reason),
      "One or more services failed to shut down",
    )
  }
}

function registerShutdown(server: Awaited<ReturnType<typeof listen>>) {
  let shuttingDown = false

  const shutdown = async () => {
    if (shuttingDown) return
    shuttingDown = true

    const timeout = setTimeout(() => {
      console.error("Server shutdown timed out")
      process.exit(1)
    }, SHUTDOWN_TIMEOUT_MS)

    try {
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
      })
      await disconnectServices()
      clearTimeout(timeout)
      process.exit(0)
    } catch (error) {
      clearTimeout(timeout)
      console.error(
        "Server shutdown failed",
        error instanceof Error ? error.message : "Unknown error",
      )
      process.exit(1)
    }
  }

  process.once("SIGINT", shutdown)
  process.once("SIGTERM", shutdown)
}

async function start() {
  // Neon suspends idle databases; the first connection can time out.
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`
      break
    } catch (error) {
      if (attempt >= 5) throw error
      await new Promise(resolve => setTimeout(resolve, 2000))
    }
  }
  await redisClient.connect()
  await redisClient.ping()

  const server = await listen()
  console.log("Backend successfully started at PORT: ", env.PORT)
  registerShutdown(server)
}

start().catch(async error => {
  console.error(
    "Server startup failed",
    error instanceof Error ? error.message : "Unknown error",
  )
  try {
    await disconnectServices()
  } catch (cleanupError) {
    console.error(
      "Startup cleanup failed",
      cleanupError instanceof Error ? cleanupError.message : "Unknown error",
    )
  }
  process.exit(1)
})