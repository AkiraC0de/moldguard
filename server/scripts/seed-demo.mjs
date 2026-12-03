// Seeds a demo account so the app has a known login without going through email OTP.
// Idempotent: safe to re-run. Never touches other users.
//
//   node scripts/seed-demo.mjs
//
// Credentials printed at the end. Override with SEED_EMAIL / SEED_PASSWORD / SEED_NAME.
import "dotenv/config";
import pg from "pg";
import argon2 from "argon2";

const email = (process.env.SEED_EMAIL ?? "moldguard.dev.team+demo@gmail.com").toLowerCase();
const password = process.env.SEED_PASSWORD ?? "MoldGuard2026!";
const displayName = process.env.SEED_NAME ?? "MoldGuard Demo";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Run from server/ with a .env file.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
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
    console.log("created user", email);
  } else {
    await client.query(
      "update users set display_name = $2, email_verified_at = coalesce(email_verified_at, now()), status = 'active' where id = $1",
      [userId, displayName],
    );
    console.log("updated user", email);
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await client.query(
    `insert into user_credentials (user_id, password_hash, failed_attempts, locked_until)
     values ($1, $2, 0, null)
     on conflict (user_id) do update set password_hash = excluded.password_hash, failed_attempts = 0, locked_until = null`,
    [userId, passwordHash],
  );

  await client.query("commit");
  console.log("\nDemo account ready");
  console.log("  email:   ", email);
  console.log("  password:", password);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error("seed failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
