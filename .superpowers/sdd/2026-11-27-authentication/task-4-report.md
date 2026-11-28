# Task 4 report — local signup and signin

## Status
DONE

## Scope completed
- Added strict Zod 4 request schemas for signup request, signup verification, signup resend, and signin.
- Normalized email input by trimming and lowercasing it at the route boundary; bounded display-name, password, and verification-code input; rejected unknown fields.
- Registered `POST /api/auth/signup/request`, `/signup/verify`, `/signup/resend`, and `/signin` with `validateBody()`.
- Added OTP request, verification, and resend controller flows using the existing OTP service. Existing-account signup requests return the same generic accepted response without sending another challenge.
- Added transactional verified-user creation: the user row and `UserCredential` row are created together, with email verification marked at creation time. Unique-race failures map to a generic account-creation conflict.
- Added password signin using the existing Argon2id service and session service. Suspended, deleted, unverified, missing, locked, and invalid-credential cases use the generic authentication error.
- Implemented five-failure, fifteen-minute credential lockout with compare-and-set retries so concurrent failures cannot overwrite one another or bypass the threshold. Successful authentication resets the credential counters.
- Added route tests for strict validation, normalization, generic existing-account handling, transactional signup, duplicate races, OTP delegation, invalid account states, lockout, concurrent lockout, and successful sessions.
- Added an offline route integration fixture exercising the real OTP and Argon2id services with deterministic database/Redis doubles; no external email was sent.

## Verification
- `npm --prefix server run test:auth`: passed; 36 tests, 36 passed, 0 failed.
- `npm --prefix server run build`: passed.
- `npm --prefix server run test:auth:redis`: skipped; no local Redis test URL was configured, so the live Lua check remained blocked rather than claiming live verification.
- `git diff --check`: passed.
- No secret, credential, password value, or OTP value was printed by the implementation or report.

## Files changed
- `server/package.json`
- `server/src/validations/authValidations.ts`
- `server/src/services/userServices.ts`
- `server/src/controllers/authController.ts`
- `server/src/routes/authRoutes.ts`
- `server/src/routes/authRoutes.test.ts`
- `.superpowers/sdd/2026-11-27-authentication/progress.md`

## Commits
- `d68f9ff server: add local signup and signin auth routes`
- A follow-up documentation commit contains this report and the corrected Task 4 ledger entry.

## Review and concerns
- Self-review was used because the user explicitly prohibited subagent dispatch. The review identified the concurrent-failure race; the compare-and-set retry and regression test were added before the final verification run.
- A live PostgreSQL/Redis/Gmail integration was not available in the local environment. The route integration fixture is deterministic and offline; production adapters remain the existing Prisma, Redis, Gmail, and session-service integrations.
- Existing unrelated worktree changes under `docs/` were left untouched.

## Review follow-up fixes
- Added dedicated signin throttling after body validation: separate Redis-backed IP and normalized-email windows share the existing `rate-limit-redis` store integration, count failed requests, skip successful requests, and return the same generic invalid-credentials body on HTTP 429.
- Added OTP-service reservation-only request/resend operations. Existing-account signup request and resend now reserve the same per-email/per-IP quotas and cooldowns as unknown emails, without creating a challenge or sending email; the generic 202 response is unchanged.
- Added a fixed Argon2id dummy-hash verification for missing, suspended, deleted, unverified, and credential-less signin users. No account-state logging or policy change was added.
- Retried successful credential counter reset with a fresh compare-and-set state after contention, and covered the path with a regression test.
- Expanded route tests for valid-format wrong OTPs, limiter response behavior, validation-before-limiter ordering, existing-account quota reservations, and dummy verification coverage.

## Follow-up verification
- `npm --prefix server run test:auth`: passed; 45 tests, 45 passed, 0 failed.
- `npm --prefix server run build`: passed.
- `npm --prefix server run test:auth:redis`: skipped; no local Redis test URL was configured, so live Lua verification remains blocked rather than claimed.
- `git diff --check`: passed.
