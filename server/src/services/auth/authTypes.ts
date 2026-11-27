export interface SessionMetadata {
  userAgent?: string
  ipAddress?: string
}

export interface SessionResponse {
  accessToken: string
  refreshToken: string
}

export interface AccessTokenClaims {
  sub: string
  iat: number
  exp: number
  iss: string
  aud: string
}

export class AuthenticationError extends Error {
  constructor(message = "Authentication failed") {
    super(message)
    this.name = "AuthenticationError"
  }
}
