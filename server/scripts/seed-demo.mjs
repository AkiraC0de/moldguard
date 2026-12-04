// Seeds a demo account so the app has a known login without going through email OTP.
// Idempotent: safe to re-run. Never touches other users.
//
//   SEED_EMAIL=you@example.com SEED_PASSWORD='...' node scripts/seed-demo.mjs
//
// Credentials must be supplied through the environment. Production and
// non-local databases are refused; the password is never printed.
import "dotenv/config";
import { pathToFileURL } from "node:url";
import pg from "pg";
import argon2 from "argon2";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function normalizedHost(hostname) {
  return hostname.replace(/^\[/, "").replace(/\]$/, "");
}

export function assertLocalDatabase(databaseUrl, nodeEnv = process.env.NODE_ENV) {
  if (nodeEnv === "production") {
    throw new Error("Refusing to seed: NODE_ENV=production is not allowed.");
  }

  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL is not a valid connection URL.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("DATABASE_URL must be a postgres connection URL.");
  }

  const host = normalizedHost(parsed.hostname);
  const socketHost = parsed.searchParams.get("host") ?? "";
  const isLocalSocket = host.length === 0 && (socketHost.length === 0 || socketHost.startsWith("/"));
  if (!LOCAL_HOSTS.has(host) && !isLocalSocket) {
    throw new Error(`Refusing to seed a non-local database host: ${parsed.hostname || "(none)"}.`);
  }
}

export function resolveSeedConfig(env = process.env) {
  const email = (env.SEED_EMAIL ?? "").trim().toLowerCase();
  const password = env.SEED_PASSWORD ?? "";
  const displayName = (env.SEED_NAME ?? "").trim() || "MoldGuard Demo";

  if (!email) throw new Error("SEED_EMAIL is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    throw new Error("SEED_EMAIL must be a valid email address.");
  }
  if (!password) throw new Error("SEED_PASSWORD is required.");
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`SEED_PASSWORD must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`);
  }

  return { email, password, displayName };
}

export async function seedDemo({ env = process.env, log = console.log } = {}) {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing. Run from server/ with a .env file.");
  }
  assertLocalDatabase(env.DATABASE_URL, env.NODE_ENV);
  const { email, password, displayName } = resolveSeedConfig(env);

  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();

  try {
    await client.query("begin");

    const existing = await client.query("select id from users where email = $1", [email]);
    let userId = existing.rows[0]?.id;

    if (userId === undefined) {
      const created = await client.query(
        "insert into users (email, display_name, email_verified_at, status) values ($1, $2, now(), 'active') returning id",
        [email, displayName],
      );
      userId = created.rows[0].id;
      log("created demo user");
    } else {
      await client.query(
        "update users set display_name = $2, email_verified_at = coalesce(email_verified_at, now()), status = 'active' where id = $1",
        [userId, displayName],
      );
      log("updated demo user");
    }

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await client.query(
      `insert into user_credentials (user_id, password_hash, failed_attempts, locked_until)
       values ($1, $2, 0, null)
       on conflict (user_id) do update set password_hash = excluded.password_hash, failed_attempts = 0, locked_until = null`,
      [userId, passwordHash],
    );

    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }

  log("Demo account ready");
  log(`  email:    ${email}`);
  log("  password: supplied through SEED_PASSWORD (not printed)");
  return email;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDemo().catch(error => {
    console.error("seed failed:", error.message);
    process.exitCode = 1;
  });
}
