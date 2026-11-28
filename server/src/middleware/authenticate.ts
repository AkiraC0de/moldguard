import type { RequestHandler } from "express"
import { AppError } from "./errorHandler.js"
import { verifyAccessToken } from "../services/auth/tokenService.js"

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string }
    }
  }
}

export const authenticate: RequestHandler = (request, _response, next) => {
  const header = request.get("authorization")
  if (!header?.startsWith("Bearer ") || header.length <= "Bearer ".length) {
    next(new AppError(401, "Authentication required"))
    return
  }

  try {
    const token = header.slice("Bearer ".length).trim()
    if (!token || token.includes(" ")) throw new Error("Malformed authorization header")
    const claims = verifyAccessToken(token)
    request.auth = { userId: claims.sub }
    next()
  } catch {
    next(new AppError(401, "Authentication required"))
  }
}