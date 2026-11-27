import express from "express"
import cookieParser from "cookie-parser"
import cors from "cors"
import { prisma } from "./lib/prisma.js"

const app = express()

app.use(express.json({ limit: "100kb" }))
app.use(cookieParser())

app.use(cors({
  credentials: true,
  // Will require future cors validation before DEPLOYMENT.
}))

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`PORT must be an integer between 1 and 65535 (got "${process.env.PORT}"). Refusing to start.`)
  process.exit(1)
}

async function start() {
  await prisma.$queryRaw`SELECT 1`
  const server = app.listen(port, () => {
    console.log("Backend successfully started at PORT: ", port)
  })

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, async () => {
      server.close()
      await prisma.$disconnect()
    })
  }
}

start().catch(async error => {
  console.error("Database connection failed", error)
  await prisma.$disconnect()
  process.exit(1)
})

