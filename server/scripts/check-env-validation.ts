import { spawnSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const serverDirectory = join(dirname(fileURLToPath(import.meta.url)), "..")
const dotenvPath = join(serverDirectory, `.env.validation-${randomUUID()}`)
const validAuthSecret = "auth-validation-secret-".repeat(3)
const validJwtSecret = "jwt-validation-secret-".repeat(3)
const malformedAuthSecret = "auth-too-short"
const malformedJwtSecret = "jwt-too-short"

const cases = [
  { name: "missing AUTH_OTP_SECRET", field: "AUTH_OTP_SECRET", authSecret: undefined, jwtSecret: validJwtSecret },
  { name: "malformed AUTH_OTP_SECRET", field: "AUTH_OTP_SECRET", authSecret: malformedAuthSecret, jwtSecret: validJwtSecret },
  { name: "missing JWT_SECRET", field: "JWT_SECRET", authSecret: validAuthSecret, jwtSecret: undefined },
  { name: "malformed JWT_SECRET", field: "JWT_SECRET", authSecret: validAuthSecret, jwtSecret: malformedJwtSecret },
] as const

for (const testCase of cases) {
  const childEnv = {
    ...process.env,
    NODE_ENV: "test",
    PORT: "3000",
    REDIS_URL: "redis://localhost:6379",
    GOOGLE_CLIENT_ID: "validation-client",
    GOOGLE_CLIENT_SECRET: "validation-client-secret",
    GOOGLE_EMAIL: "validation@example.com",
    GOOGLE_REDIRECT_URI: "http://localhost/callback",
    CORS_ORIGIN: undefined,
    GOOGLE_GMAIL_REFRESH_TOKEN: undefined,
    JWT_ISSUER: undefined,
    JWT_AUDIENCE: undefined,
    AUTH_OTP_SECRET: testCase.authSecret,
    JWT_SECRET: testCase.jwtSecret,
    DOTENV_CONFIG_PATH: dotenvPath,
  }

  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module", "--eval", "await import('./src/config/env.ts')"],
    { cwd: serverDirectory, env: childEnv, encoding: "utf8", windowsHide: true },
  )
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
  const expectedSecretValues = [testCase.authSecret, testCase.jwtSecret].filter(
    (value): value is string => value !== undefined,
  )

  if (result.error || result.status === 0) {
    throw new Error(`${testCase.name}: startup validation did not fail`)
  }
  if (!output.includes(testCase.field)) {
    throw new Error(`${testCase.name}: output did not identify ${testCase.field}`)
  }
  if (expectedSecretValues.some(secret => output.includes(secret))) {
    throw new Error(`${testCase.name}: validation output exposed a secret value`)
  }

  console.log(`${testCase.name}: passed`)
}

console.log("Environment validation checks passed without printing secret values")
