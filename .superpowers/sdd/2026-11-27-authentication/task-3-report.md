# Task 3 report — Redis OTP challenge and email template

## Status
DONE — review findings fixed

## Scope completed
- Added `server/src/services/auth/otpService.ts` with the requested `requestSignupOtp`, `verifySignupOtp`, and `resendSignupOtp` interfaces.
- Generates six-digit OTPs with `crypto.randomInt`, stores only HMAC-SHA256 digests plus attempt/creation metadata, and uses fixed-length `timingSafeEqual` comparison.
- Uses Redis Lua scripts for atomic request/resend rate reservations and compare-and-consume verification. Verification attempts are capped at five; challenges expire after ten minutes; successful codes are single-use.
- Added per-email and per-IP send limits plus a Redis resend cooldown.
- Added `server/src/services/auth/authEmailTemplates.ts` with a plain-text ten-minute verification email using the existing `sendEmail` contract; the OTP is never logged or stored in plaintext.
- Added focused `node:test` coverage for valid/wrong/fifth-failure/expired/one-time verification, resend cooldown, HMAC behavior, atomic concurrent consumption, send limits, and plain-text sender/log behavior.
- Extended `server/package.json` `test:auth` to include the OTP tests.

## Verification
- `npx tsx --test src/services/auth/otpService.test.ts`: passed; 10 tests, 10 passed, 0 failed.
- `npm run test:auth`: passed; 19 tests, 19 passed, 0 failed.
- `npm run build`: passed.
- `git diff --check`: passed.
- Tests use an injected fake Redis and mocked sender; no real email was sent. No OTP or secret values were printed.
- `task-done` recorded the completion ledger for commit range `0141130..3a57145` with `npm --prefix server run test:auth`.
- Final review: self-review (no subagent tool); no Critical or Important findings.

## Commit
- `server: add Redis-backed signup OTP challenge`

## Concerns
- Redis and Gmail live integration were not exercised because this task's focused test harness is offline; the production path uses the existing `redisClient` and `sendEmail` integrations.
- Existing dependency audit findings from prior tasks remain outside this task's scope.

## Review-fix append
- Delivery failure now runs an atomic nonce-checked cleanup Lua script that removes only the active challenge and resend cooldown; per-email and per-IP quota counters remain consumed, so retries cannot bypass abuse limits.
- Service-boundary email validation now uses the existing Zod email parser before any Redis reservation.
- OTP verify Lua no longer redundantly compares the candidate digest after the caller's fixed-length `timingSafeEqual`; it validates the challenge reservation snapshot and uses the comparison result.
- The no-log regression intercepts `debug`, `error`, `info`, `log`, and `warn`, and asserts no generated code appears in captured output.
- Added `server/src/services/auth/otpService.redis.test.ts` and `npm run test:auth:redis`. It runs the real Redis client/Lua path only for localhost/loopback `REDIS_URL` or `OTP_TEST_REDIS_URL`; current environment is explicitly blocked/skipped because no local Redis URL is configured. No live Redis verification is claimed.

## Review-fix verification
- `npx tsx --test src/services/auth/otpService.test.ts`: passed; 12 tests, 12 passed, 0 failed.
- `npm run test:auth`: passed; 21 tests, 21 passed, 0 failed.
- `npm run test:auth:redis`: skipped; 0 passed, 1 blocked/skipped, 0 failed (`OTP_TEST_REDIS_URL` not configured).
- `npm run build`: passed.
- `git diff --check`: passed.
