# Database and demo data guide

Written for both humans and coding agents working on the MoldGuard server.

## What this service is

Express 5 + Prisma 7 API for accounts and sessions. It runs as a plain Node process (`npm run dev`, port 3000). Nothing is deployed; the hosted pieces are **Neon Postgres** (`DATABASE_URL`) and **Upstash Redis** (`REDIS_URL`).

## Commands

```bash
npm ci
npx prisma generate          # after any schema change; output is src/generated (gitignored)
npm run dev                  # tsx watch, reads .env
npm test                     # auth, sensor, security, quota, and seed tests
npm run test:auth:redis      # live Redis OTP test, uses TEST_REDIS_URL
npm run check:env            # validates every required env var
# Local Postgres only; requires SEED_EMAIL and SEED_PASSWORD in the environment.
node scripts/seed-demo.mjs   # creates/updates the demo account (idempotent)
```

## Neon database

`DATABASE_URL` lives in `.env` (Neon pooler, TLS required). The Prisma CLI does **not** read it: `prisma7.config.ts` points the datasource at `process.env.NEON_URI`. For CLI commands run:

```bash
NEON_URI="$DATABASE_URL" npx prisma migrate dev --name your_change
NEON_URI="$DATABASE_URL" npx prisma migrate deploy
```

Runtime code uses `DATABASE_URL` through `@prisma/adapter-pg` (`src/lib/prisma.ts`).

### Tables (public schema)

| Table | Columns | Notes |
| --- | --- | --- |
| `users` | `id uuid pk` (default `uuidv7()`), `email citext unique`, `email_verified_at timestamptz`, `display_name`, `avatar_url`, `status text default 'active'`, `created_at`, `updated_at` | `email` is citext: compare case-insensitively, normalize to lowercase before writing. |
| `user_credentials` | `user_id uuid pk fk users on delete cascade`, `password_hash text`, `failed_attempts int`, `locked_until timestamptz`, `updated_at` | Argon2id hashes only, never plaintext. Google-first accounts have **no row** here until a password reset creates one. |
| `user_identities` | `id uuid pk`, `user_id fk`, `provider text`, `provider_user_id text`, `provider_email citext`, `created_at`, `last_used_at` | Unique on `(provider, provider_user_id)`. `provider = 'google'` for OAuth users. |
| `user_sessions` | `id uuid pk`, `user_id fk`, `refresh_token_hash bytea unique`, `user_agent`, `ip_address inet`, `expires_at`, `revoked_at`, `created_at` | Stores SHA-256 of the refresh token, never the token. Logout and rotation set `revoked_at`; rows are not deleted. |

### Invariants

- Access tokens are 15 min HS256 JWTs (`sub` = user id). Refresh tokens last 30 days and **rotate on every refresh**; a replayed token revokes the session family.
- Only `status = 'active'` and `email_verified_at is not null` users can authenticate.
- IDs come from the database (`uuidv7()`); never insert your own.
- OTPs, reset tokens and rate limits live in Redis (`AUTH_OTP_SECRET`, `JWT_SECRET`), not Postgres.

### Migrations

- `prisma/schema.prisma` is the source of truth. Never hand-edit the live schema.
- Never run `prisma migrate reset` or `db push --force-reset` against Neon. There is no second environment.
- Migrations are additive and reviewed. A destructive change needs an owner decision and a Neon branch first.

## Seeding and demo data

- `node scripts/seed-demo.mjs` creates or repairs the demo account. It requires `SEED_EMAIL` and `SEED_PASSWORD` (8–128 characters) in the environment, refuses `NODE_ENV=production` and any non-local `DATABASE_URL`, never prints the password, and only touches that one email. `SEED_NAME` overrides the display name. Re-running is safe; point `DATABASE_URL` at a local Postgres, not Neon.
- Devices, readings, weather and analytics are **not in Postgres**. Device metadata and settings live in app storage per account. Readings come from the server's deterministic simulator at `GET /api/devices/:deviceId/reading` (auth required); weather and multi-day analytics remain labelled sample data in the app. The empty state's **or load demo data** action fills two local pods so every screen has content. A real devices API would replace that local state, not the schema.

## Rules for agents

1. Read before write. Inspect with `select`/Prisma reads; change rows only when the task explicitly asks.
2. Never print secrets, tokens, password hashes, or full email lists. Use ids or masked emails in reports.
3. Do not delete users or sessions to "clean up". Revoke sessions via `revoked_at`.
4. Use the API for auth flows so rate limits, OTP hashing and rotation stay intact. Direct SQL is for inspection and seeds only.
5. Clearing Redis logs everyone out of OTP and reset flows and resets rate limits; treat it as destructive.
6. Run `npm test` and `npx tsc --noEmit` before declaring a change done.
7. The only safe shared test account is the seeded demo account. Do not create ad-hoc accounts on production-like data without a cleanup plan.

## Health checks

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/auth/me   # 401 = alive
node scripts/check-db.mjs                                                    # row counts (see below)
```

`scripts/check-db.mjs` prints table row counts only, never rows or emails:

```js
// node scripts/check-db.mjs
import "dotenv/config";
import pg from "pg";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
for (const t of ["users", "user_credentials", "user_identities", "user_sessions"]) {
  const r = await c.query(`select count(*)::int as n from ${t}`);
  console.log(t, r.rows[0].n);
}
await c.end();
```
