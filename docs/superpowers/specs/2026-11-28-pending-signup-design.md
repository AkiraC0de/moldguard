# Pending Signup Design

## Intent

Change normal email signup so users enter their email, display name, and password once. The server keeps the signup pending in Redis until the email OTP is verified. No PostgreSQL user is created before verification.

## Goals

- Keep the existing email OTP flow and generic account-enumeration responses.
- Store only a short-lived Argon2id password hash, never the plaintext password.
- Create `users` and `user_credentials` only after a successful OTP verification.
- Make `/api/auth/signup/verify` accept only the email and OTP.
- Delete pending signup state after successful verification and after terminal failure/expiry where applicable.
- Keep this change server-only; do not modify `app/`.

## Non-goals

- No Prisma schema change or new database table.
- No changes to Google signup, password reset, sign-in, or account linking.
- No change to the mobile app in this work.

## Approaches

1. **Pending signup in Redis — selected.** Store email, display name, and Argon2id password hash with a short TTL. This avoids unverified database rows and prevents the client from resending the password.
2. **Create an unverified database user.** Rejected because abandoned signups create persistent rows and require cleanup and more account-state handling.
3. **Resend signup fields during OTP verification.** This is the current behavior. Rejected because it duplicates user input and makes the client retain the password.

## Design

### Request

`POST /api/auth/signup/request` continues to receive:

```json
{
  "email": "raven@example.com",
  "displayName": "Raven Akira",
  "password": "a-password-at-least-8-characters"
}
```

It validates the fields, checks for an existing account, hashes the password, stores a pending signup record in Redis, reserves/sends the OTP, and returns the existing `202` generic message. If email delivery fails, the matching pending signup and OTP challenge are cleaned up while rate-limit counters remain consumed.

### Verify

`POST /api/auth/signup/verify` changes to:

```json
{
  "email": "raven@example.com",
  "code": "123456"
}
```

The server verifies and consumes the OTP, loads the pending signup record, creates the user and credential transactionally, deletes the pending record, creates a session, and returns the existing session response.

### Pending record

Use a separate namespace/key from the OTP challenge:

```text
auth:signup-pending:<normalized-email>
```

The value is JSON containing:

```text
email
 displayName
passwordHash
reservationId
```

The record TTL matches the OTP TTL. The reservation ID binds the pending record to the request that created it so a stale request cannot overwrite or delete a newer pending signup. The password hash is never returned, logged, or sent by email.

### Concurrency and failures

- Reserve the OTP and pending signup atomically enough that a request cannot leave a new OTP with an old pending signup.
- Verify the OTP before reading the pending record.
- Consume the OTP before creating the database records; duplicate verification cannot create a second account.
- If pending data is missing or malformed, return the same generic invalid/expired verification response and do not create a user.
- If database creation loses a duplicate race, map it to the existing generic account-conflict response.
- Do not delete a newer pending record when an older delivery failure is being compensated.
- Do not change existing OTP rate-limit or cooldown counters on delivery failure.

## Constraints

- Existing Prisma 7/PostgreSQL schema remains unchanged.
- Existing Redis client and Lua OTP patterns are reused.
- Existing Argon2id password service is reused.
- Secrets remain in ignored environment files.
- No source files under `app/` are modified.

## Files expected to change

- `server/src/services/auth/pendingSignupService.ts`: pending signup value/key/Redis operations and atomic reservation helpers.
- `server/src/services/auth/pendingSignupService.test.ts`: unit tests for TTL, hash-only storage, normalization, stale reservation protection, malformed/missing state, and cleanup.
- `server/src/services/auth/otpService.ts`: expose the OTP reservation identifier or integrate pending-signup reservation with the existing request/delivery compensation path without duplicating counters.
- `server/src/validations/authValidations.ts`: remove `displayName` and `password` from `signupVerifySchema`; keep them required on `signupRequestSchema`.
- `server/src/controllers/authController.ts`: store pending signup data during request and load it during verification; keep the existing response and transaction boundary.
- `server/src/routes/authRoutes.test.ts`: update request/verify payloads and add integration coverage proving the request does not create a database user and verification creates one using Redis-pending data.
- `server/src/services/auth/otpService.test.ts`: cover pending-signup interaction where it belongs to the OTP reservation contract.
- `server/src/services/auth/otpService.redis.test.ts`: exercise pending data and stale cleanup against `TEST_REDIS_URL` when configured.
- `server/README.md`: document the revised request and verify payloads.
- `server/package.json`: include new tests in `test:auth` if a new test file is added.

## Acceptance criteria

- Requesting signup with valid email, name, and password sends an OTP but leaves the database user count unchanged.
- Redis contains only an Argon2id password hash, never the raw password.
- Verification accepts only email and code.
- A valid verification creates one user and one credential and returns a session.
- Replaying the OTP or using an expired/missing pending record creates no user.
- Existing-account requests still return the same generic response and do not create pending data or send an OTP.
- Delivery failures clean up only matching pending state and OTP challenge, while rate limits remain consumed.
- All existing auth tests continue to pass.
- No mobile files are changed.
