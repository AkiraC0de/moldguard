# Task 1 report — authentication configuration and dependencies

## Status
DONE

## Scope completed
- Added runtime dependencies `argon2` and `google-auth-library` to `server/package.json` and `server/package-lock.json`.
- Added Zod validation for required `AUTH_OTP_SECRET` and `JWT_SECRET`; both require at least 32 non-whitespace characters.
- Added fixed JWT configuration: issuer `moldguard-api` and audience `moldguard-mobile`, exposed through `env.JWT_ISSUER` and `env.JWT_AUDIENCE`.
- Added `server/src/config/auth.ts` with policy constants: OTP TTL 600 seconds, OTP max attempts 5, access JWT TTL 900 seconds, refresh TTL 2,592,000 seconds, password lockout 5 failures for 900 seconds.
- Preserved existing Google/Gmail and Redis configuration; no auth routes or unrelated behavior were modified.

## Verification
- `npm run build`: passed.
- Final validation harness: passed missing-secret, malformed-secret, real ignored `.env`, fixed JWT policy, dependency runtime-import, and `git diff --check` checks.
- Secret values were not printed or included in the repository diff.
- `npm audit --omit=dev`: reports 3 existing high-severity transitive Prisma/Effect findings; no forced remediation was applied because it is outside Task 1 scope.

## Commit
- `54ac867 server: configure authentication dependencies`

## Review concerns
- The repository already has three high-severity audit findings through the existing Prisma dependency path; they remain for a later dependency-maintenance task.
- The ignored local `.env` was populated with generated values for the newly required keys so the real-environment validation could run; no values were read back or reported.

## Fix report — reproducible environment validation check
- Added `server/scripts/check-env-validation.ts` and the `npm run check:env` script.
- The check runs isolated startup-validation cases for missing and malformed `AUTH_OTP_SECRET` and `JWT_SECRET`, asserts field-specific errors, and fails if a test secret appears in output.

### Verification command and output
```text
$ cd server && npm run check:env
missing AUTH_OTP_SECRET: passed
malformed AUTH_OTP_SECRET: passed
missing JWT_SECRET: passed
malformed JWT_SECRET: passed
Environment validation checks passed without printing secret values

$ cd server && npm run build
ok
```
