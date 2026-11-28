import { createHash, randomBytes } from "node:crypto"
import { AuthenticationError } from "./authTypes.js"

const RESET_TOKEN_TTL_SECONDS = 10 * 60
const RESET_TOKEN_SCRIPT = `
local value = redis.call('GET', KEYS[1])
if not value then
  return nil
end
redis.call('DEL', KEYS[1])
return value
`

interface ResetTokenRedis {
  set(key: string, value: string, options: { EX: number }): Promise<unknown>
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>
}

export function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex")
}

export interface PasswordResetTokenServiceDependencies {
  redis: ResetTokenRedis
  randomBytes?: (size: number) => Buffer
}

export function createPasswordResetTokenService(dependencies: PasswordResetTokenServiceDependencies) {
  const random = dependencies.randomBytes ?? randomBytes

  async function createResetToken(userId: string): Promise<string> {
    const token = random(32).toString("base64url")
    await dependencies.redis.set(
      `auth:password-reset-token:${hashPasswordResetToken(token)}`,
      JSON.stringify({ userId }),
      { EX: RESET_TOKEN_TTL_SECONDS },
    )
    return token
  }

  async function consumeResetToken(token: string): Promise<{ userId: string }> {
    const raw = await dependencies.redis.eval(RESET_TOKEN_SCRIPT, {
      keys: [`auth:password-reset-token:${hashPasswordResetToken(token)}`],
      arguments: [],
    })
    if (typeof raw !== "string") throw new AuthenticationError("Invalid password reset token")
    try {
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed !== "object" || parsed === null || !("userId" in parsed) || typeof parsed.userId !== "string") {
        throw new Error("invalid payload")
      }
      return { userId: parsed.userId }
    } catch {
      throw new AuthenticationError("Invalid password reset token")
    }
  }

  return { createResetToken, consumeResetToken }
}
