import type { ErrorRequestHandler, RequestHandler } from "express"
import { Prisma } from "../generated/client.js"
import { ZodError } from "zod"

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = "AppError"
  }
}

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(new AppError(404, `Route not found: ${request.method} ${request.path}`))
}

export const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      error: "Validation failed",
      details: error.issues.map(issue => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    })
    return
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({ error: error.message })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    response.status(409).json({ error: "A record with that value already exists" })
    return
  }

  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Malformed JSON" })
    return
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    response.status(413).json({ error: "Request body too large" })
    return
  }

  console.error("Unhandled request error", {
    method: request.method,
    path: request.path,
    name: error instanceof Error ? error.name : "UnknownError",
    message: error instanceof Error ? error.message : "Unknown error",
    stack: process.env.NODE_ENV === "production" || !(error instanceof Error) ? undefined : error.stack,
  })
  response.status(500).json({ error: "Internal server error" })
}
