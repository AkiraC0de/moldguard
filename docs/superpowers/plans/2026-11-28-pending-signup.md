# Pending Signup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let normal signup users submit their name and password once, keep only a short-lived password hash in Redis, and create the PostgreSQL account only after OTP verification.

**Architecture:** `/signup/request` validates the full signup input, hashes the password with the existing Argon2id service, and stores a pending signup record in a dedicated Redis namespace alongside the existing OTP challenge. `/signup/verify` accepts only the normalized email and code, consumes the OTP, retrieves pending data, creates `User` and `UserCredential` transactionally, deletes the pending record, and issues the existing session. No Prisma schema or mobile files change.

**Tech Stack:** Express 5, TypeScript NodeNext, Zod, Redis Lua scripts through the existing `redis` client, Argon2id, Prisma 7/PostgreSQL, Node test runner.

**Spec:** `docs/superpowers/specs/2026-11-28-pending-signup-design.md`

## Global Constraints

- Do not create PostgreSQL users or credentials during `/api/auth/signup/request`.
- Never store or log the plaintext password; store only its Argon2id hash.
- Keep the pending record and OTP challenge short-lived with the existing OTP TTL.
- Use a separate Redis namespace: `auth:signup-pending:<normalized-email>`.
- Preserve generic existing-account and authentication responses.
- Do not modify files under `app/`.
- Reuse the existing OTP, password, user-service, Redis, and session patterns.
- Do not use runtime `REDIS_URL` for live tests; use `TEST_REDIS_URL` only.

## Review Focus

- A delivery failure must not delete a newer pending signup or OTP challenge; test reservation matching.
- A missing or malformed pending record after OTP verification must not create a database user; test the generic failure.
- Concurrent/replayed verification must create at most one user; test OTP consumption and pending deletion.
- An existing email must not create pending state or send an OTP; test the generic response.
- Redis must contain no plaintext password; assert the stored value does not contain it and contains an Argon2id hash.

---

### Task 1: Define the pending-signup Redis contract

**Files:**
- Create: `server/src/services/auth/pendingSignupService.ts`
- Test: `server/src/services/auth/pendingSignupService.test.ts`
- Modify: `server/package.json` only if the new test file is not already included by the existing test script

**Interfaces:**
- Consumes: existing `OtpRedisClient`-compatible Redis `eval`/read operations and the existing password-hash type.
- Produces:
  - `PENDING_SIGNUP_TTL_SECONDS` equal to the existing OTP TTL.
  - `buildPendingSignupKey(email: string): string`.
  - `PendingSignupRecord` containing `email`, `displayName`, `passwordHash`, and `reservationId`.
  - `PendingSignupService` with `store(record, reservationId)`, `get(email)`, and `deleteIfReservationMatches(email, reservationId)`.

- [ ] **Step 1: Write failing unit tests**

Test these exact behaviors:

- `buildPendingSignupKey` normalizes/uses the normalized email namespace.
- `store` writes JSON with `email`, `displayName`, `passwordHash`, and `reservationId`, applies the OTP TTL, and never writes the plaintext password because the service accepts only `passwordHash`.
- `get` returns a valid record and returns `null` for missing, expired, malformed, or mismatched records.
- `deleteIfReservationMatches` deletes only the matching reservation and leaves a newer reservation intact.

- [ ] **Step 2: Run the focused test and confirm it fails**

Run from `server/`:

```bash
npx tsx --test src/services/auth/pendingSignupService.test.ts
```

Expected: FAIL because the service does not exist yet.

- [ ] **Step 3: Implement the minimal service**

Use a dedicated key namespace and Redis `SET` with an explicit TTL. Parse and validate JSON at the service boundary. Use an atomic compare-and-delete Lua script for `deleteIfReservationMatches` so stale cleanup cannot remove newer state.

- [ ] **Step 4: Run the focused test and confirm it passes**

```bash
npx tsx --test src/services/auth/pendingSignupService.test.ts
```

Expected: all focused pending-signup tests pass.

- [ ] **Step 5: Commit**

```bash
git add server/src/services/auth/pendingSignupService.ts server/src/services/auth/pendingSignupService.test.ts server/package.json
 git commit -m "server: add pending signup Redis state"
```

### Task 2: Connect pending signup state to the OTP reservation lifecycle

**Files:**
- Modify: `server/src/services/auth/otpService.ts`
- Modify: `server/src/services/auth/otpService.test.ts`
- Modify: `server/src/services/auth/otpService.redis.test.ts`

**Interfaces:**
- Consumes: `PendingSignupService` from Task 1 and the existing OTP request/resend scripts.
- Produces: a request path that returns or accepts the exact OTP reservation identifier needed to bind pending signup storage and delivery cleanup, without changing existing password-reset or resend behavior.

- [ ] **Step 1: Write failing lifecycle tests**

Add tests proving:

- A new signup request can bind pending signup data to the OTP reservation.
- A failed email delivery removes the matching pending signup and challenge.
- A stale failed delivery cannot remove a newer pending signup.
- Existing-account reservation paths still create no pending signup data.
- Existing OTP send limits and cooldowns remain unchanged.

For the live Redis test, add unique pending keys to the cleanup list and verify the same behaviors against `TEST_REDIS_URL` when configured.

- [ ] **Step 2: Run the focused tests and confirm the new assertions fail**

```bash
npx tsx --test src/services/auth/otpService.test.ts src/services/auth/otpService.redis.test.ts
```

Expected: the new pending-signup assertions fail before integration is implemented; existing tests should continue to identify the unchanged baseline.

- [ ] **Step 3: Implement the smallest compatible contract**

Preserve the existing OTP Lua scripts and rate-limit semantics. Thread the reservation ID from challenge creation through delivery compensation, and make cleanup compare the reservation ID before deleting pending signup state. Do not add a second set of send counters.

- [ ] **Step 4: Run the focused tests**

```bash
npx tsx --test src/services/auth/otpService.test.ts
```

If `TEST_REDIS_URL` is configured, also run:

```bash
npm run test:auth:redis
```

Expected: focused tests pass; live Redis test passes or is explicitly skipped only when the dedicated URL is absent.

- [ ] **Step 5: Commit**

```bash
git add server/src/services/auth/otpService.ts server/src/services/auth/otpService.test.ts server/src/services/auth/otpService.redis.test.ts
 git commit -m "server: bind pending signup to OTP delivery"
```

### Task 3: Change the signup HTTP contract and controller flow

**Files:**
- Modify: `server/src/validations/authValidations.ts`
- Modify: `server/src/controllers/authController.ts`
- Modify: `server/src/routes/authRoutes.ts` only if dependency injection signatures need the new service
- Modify: `server/src/routes/authRoutes.test.ts`

**Interfaces:**
- Consumes: Task 1 pending-signup service, Task 2 OTP reservation lifecycle, existing `UserService.createVerifiedUser`, and existing session creation.
- Produces:
  - `signupRequestSchema`: `{ email, displayName, password }` unchanged.
  - `signupVerifySchema`: `{ email, code }` only.
  - `/signup/request`: hashes and stores pending signup data before sending the OTP for an unknown email.
  - `/signup/verify`: verifies `{ email, code }`, creates the account from pending data, and returns the existing session response.

- [ ] **Step 1: Update route tests first**

Change verification requests to send only:

```json
{ "email": "person@example.com", "code": "123456" }
```

Add assertions that:

- `/signup/request` leaves `FakeAuthDatabase.users` empty.
- `/signup/verify` creates the expected display name and credential from pending Redis state.
- Verification with extra `displayName` or `password` is rejected by the strict schema.
- Missing, expired, or malformed pending data returns the generic invalid/expired response and leaves the database unchanged.
- A wrong OTP does not create a user.

- [ ] **Step 2: Run the route tests and confirm the changed contract fails**

```bash
npx tsx --test src/routes/authRoutes.test.ts
```

Expected: changed verification tests fail because the current controller still requires the repeated fields and does not load pending state.

- [ ] **Step 3: Update validation and controller code**

Remove `displayName` and `password` from `signupVerifySchema`. In the request handler, hash the validated password before storing pending state. In the verify handler, call OTP verification first, load the pending record, then pass its email, display name, and password hash through a service method that creates the user without hashing an already-hashed password again. Keep the database transaction in the user service and issue the session only after it succeeds.

If the existing user-service contract cannot safely accept a pre-hashed credential, add a narrowly named method such as `createVerifiedUserFromHash({ email, displayName, passwordHash })`; do not weaken `createVerifiedUser` or accept raw password storage.

- [ ] **Step 4: Run the route tests**

```bash
npx tsx --test src/routes/authRoutes.test.ts
```

Expected: all route tests pass, including the new request/verify contract tests.

- [ ] **Step 5: Commit**

```bash
git add server/src/validations/authValidations.ts server/src/controllers/authController.ts server/src/routes/authRoutes.ts server/src/routes/authRoutes.test.ts
 git commit -m "server: create signup after OTP verification"
```

### Task 4: Verify the complete auth suite and document the contract

**Files:**
- Modify: `server/README.md`
- Modify: `server/package.json` if test coverage needs a script update

**Interfaces:**
- Consumes: completed Tasks 1–3.
- Produces: documented request/verify payloads and a verified server-only implementation.

- [ ] **Step 1: Update the README**

Document:

```http
POST /api/auth/signup/request
```

with `email`, `displayName`, and `password`, and:

```http
POST /api/auth/signup/verify
```

with only `email` and `code`. State plainly that the request stores temporary pending data in Redis and creates no database account until verification succeeds.

- [ ] **Step 2: Run the full verification commands**

From `server/`:

```bash
npm run build
npm run test:auth
npm run check:env
git diff --check
```

If the dedicated Redis URL is available:

```bash
npm run test:auth:redis
```

Expected: build passes, all auth tests pass, environment checks pass, and diff check is clean.

- [ ] **Step 3: Refresh CodeGraph**

From the repository root:

```bash
codegraph sync .
```

Expected: CodeGraph reports the index is up to date.

- [ ] **Step 4: Review scope**

```bash
git status --short --branch
git diff --name-only -- app
```

Expected: only server files, documentation, and the plan/spec are changed; no `app/` files are modified.

- [ ] **Step 5: Commit**

```bash
git add server/README.md server/package.json docs/superpowers/specs/2026-11-28-pending-signup-design.md docs/superpowers/plans/2026-11-28-pending-signup.md
 git commit -m "docs: plan pending signup flow"
```

The implementation commits from Tasks 1–3 remain separate from this documentation commit.
