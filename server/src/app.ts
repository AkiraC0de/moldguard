import express, { type RequestHandler } from "express"
import cookieParser from "cookie-parser"
import cors from "cors"
import helmet from "helmet"
import { createDefaultAuthRouter } from "./routes/authRoutes.js"
import { createSensorRouter } from "./routes/sensorRoutes.js"
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js"
import { env } from "./config/env.js"

export function createApp(
  rateLimiter: RequestHandler,
  authRoutes = createDefaultAuthRouter(),
) {
  const app = express()

  app.disable("x-powered-by")
  app.use(helmet())
  app.use(cors({
    credentials: true,
    origin: env.CORS_ORIGIN ?? false,
  }))
  // The general limiter protects authentication routes. Sensor polling has its own
  // per-user budget inside the sensor router so three pods do not drain this bucket.
  app.use("/api/auth", rateLimiter)
  app.use(express.json({ limit: "100kb" }))
  app.use(express.urlencoded({ extended: false, limit: "20kb" }))
  app.use(cookieParser())
  app.use("/api/auth", authRoutes)
  app.use("/api/devices", createSensorRouter())
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
