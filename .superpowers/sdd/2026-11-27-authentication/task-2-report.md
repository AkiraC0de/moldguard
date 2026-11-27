# Task 2 report — shared auth primitives and session service

## Status
DONE

## Scope completed
- Added `server/src/services/auth/authTypes.ts` with `SessionMetadata`, `SessionResponse`, `AccessTokenClaims`, and a generic `AuthenticationError`.
- Added `server/src/services/auth/passwordService.ts` with Argon2id `hashPassword()` and safe `verifyPassword()` behavior.
- Added `server/src/services/auth/tokenService.ts` with fixed HS256 JWT issuer/audience validation, 15-minute access-token claims, cryptographically random opaque refresh tokens, SHA-256 refresh-token hashing, and 30-day expiry calculation.
- Added `server/src/services/auth/sessionService.ts` with session creation, metadata persistence, refresh rotation, conditional revocation, replay detection, all-session revocation on known revoked-token replay, generic unknown-token authentication errors, and idempotent revocation.
- Added focused `node:test` coverage for Argon2id hashing, valid/invalid password verification, access-token claims and issuer/audience rejection, and opaque refresh-token hashing.
- Added `test` and `test:auth` scripts to `server/package.json`.

## Verification
- `npm run test:auth`: passed; 5 tests, 5 passed, 0 failed.
- `npm run build`: passed.
- `git diff --check`: passed.
- Tests and build did not print secret values.

## Commit
- Implementation committed on `main` with message `server: add auth session primitives`; the final commit is reported in the task handoff.

## Concerns
- Session-service integration tests against PostgreSQL were not added because the repository has no configured auth test harness or disposable database fixture; the Prisma transaction path is type-checked by the build and remains covered by the implementation contract for the next route/integration tasks.
- Existing dependency audit findings from Task 1 remain outside this task's scope.
- The repository already contained an untracked `docs/` directory; it was not modified or included in the Task 2 commit.
