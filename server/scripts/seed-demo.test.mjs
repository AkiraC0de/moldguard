import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { test } from "node:test"
import { assertLocalDatabase, resolveSeedConfig, seedDemo } from "./seed-demo.mjs"

test("seed credentials are required from the environment with no defaults", () => {
  assert.throws(() => resolveSeedConfig({}), /SEED_EMAIL is required/)
  assert.throws(() => resolveSeedConfig({ SEED_EMAIL: "person@example.com" }), /SEED_PASSWORD is required/)
  assert.throws(
    () => resolveSeedConfig({ SEED_EMAIL: "person@example.com", SEED_PASSWORD: "short" }),
    /SEED_PASSWORD must be 8-128 characters/,
  )
  assert.throws(
    () => resolveSeedConfig({ SEED_EMAIL: "not-an-email", SEED_PASSWORD: "correct-password" }),
    /valid email/,
  )
})

test("seed config normalizes the email without printing the password", () => {
  const config = resolveSeedConfig({
    SEED_EMAIL: " Person@Example.com ",
    SEED_PASSWORD: "correct-password",
    SEED_NAME: " Demo ",
  })
  assert.deepEqual(config, {
    email: "person@example.com",
    password: "correct-password",
    displayName: "Demo",
  })
})

test("local database URLs are accepted", () => {
  for (const url of [
    "postgresql://user:pass@localhost:5432/moldguard",
    "postgresql://user:pass@127.0.0.1/moldguard",
    "postgresql://user:pass@[::1]:5432/moldguard",
    "postgresql:///moldguard?host=/var/run/postgresql",
  ]) {
    assert.doesNotThrow(() => assertLocalDatabase(url, "development"))
  }
})

test("production and non-local databases are refused", () => {
  assert.throws(
    () => assertLocalDatabase("postgresql://user:pass@localhost/moldguard", "production"),
    /production/,
  )
  assert.throws(
    () => assertLocalDatabase("postgresql://user:pass@db.example.com/moldguard", "development"),
    /non-local database host/,
  )
  assert.throws(
    () => assertLocalDatabase("postgresql://user:pass@10.0.0.4/moldguard", "development"),
    /non-local database host/,
  )
})

test("seedDemo refuses before connecting when the target is not local", async () => {
  await assert.rejects(
    seedDemo({
      env: {
        NODE_ENV: "development",
        DATABASE_URL: "postgresql://user:pass@db.example.com/moldguard",
        SEED_EMAIL: "person@example.com",
        SEED_PASSWORD: "correct-password",
      },
      log: () => {},
    }),
    /non-local database host/,
  )
})

test("running the script with production settings prints no password", () => {
  const password = "SuperSecret123!"
  const result = spawnSync(process.execPath, ["scripts/seed-demo.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://user:pass@localhost:5432/moldguard",
      SEED_EMAIL: "person@example.com",
      SEED_PASSWORD: password,
    },
  })

  const output = `${result.stdout}${result.stderr}`
  assert.equal(result.status, 1)
  assert.match(output, /Refusing to seed: NODE_ENV=production/)
  assert.equal(output.includes(password), false)
})
