# SDD ledger — plan: docs/superpowers/plans/2026-11-27-authentication.md

Execution mode: direct on main, explicitly approved by user.
Spec: docs/superpowers/specs/2026-11-27-auth-design.md
Plan: docs/superpowers/plans/2026-11-27-authentication.md

## Preflight scan

| Scope | Shared files/interfaces | Result | Ruling |
|---|---|---|---|
| Task 1 ↔ Task 3 | `server/src/config/env.ts`; auth constants consumed by OTP | Task 1 adds secret/config shape; Task 3 consumes it. | Ruling: Task 1 owns the env fields and shared constants; Task 3 must not redefine them — cost if wrong: duplicate defaults or startup mismatch. |
| Task 1 ↔ Task 5 | `server/src/config/env.ts`; Google client ID | Task 1 preserves existing Google env and adds auth config; Task 5 consumes the single client ID. | Ruling: keep Gmail sender credentials separate from Google login use; cost if wrong: login acceptance coupled to mail authorization. |
| Task 2 ↔ Task 4 | session/password service interfaces; Prisma users/credentials/sessions | Task 2 produces primitives; Task 4 creates local users and calls session creation. | Ruling: Task 4 uses Task 2 interfaces and does not duplicate hashing/token logic — cost if wrong: inconsistent security behavior. |
| Task 2 ↔ Task 6 | refresh/logout/session middleware interfaces | Task 6 wires the session service and access-token verifier. | Ruling: Task 2 owns rotation/replay semantics; Task 6 only maps HTTP input/output — cost if wrong: replay bypass. |
| Task 3 ↔ Task 4 | OTP service and Gmail sender | Task 3 owns challenge state/email delivery; Task 4 owns route/controller input. | Ruling: route layer never generates or stores OTPs — cost if wrong: plaintext leakage and duplicated rate limits. |
| Task 4 ↔ Task 5 | `authController.ts`, `authRoutes.ts`, shared auth response | Both add auth endpoints to the same files. | Ruling: preserve one controller/router composition and append Google behavior without rewriting local behavior — cost if wrong: route regression. |
| Task 4 ↔ Task 6 | `authRoutes.ts`, `authController.ts` | Local routes and session routes share files. | Ruling: route schemas/controllers remain focused; session endpoints reuse shared session service — cost if wrong: mixed validation and auth policy. |
| Task 5 ↔ Task 7 | Google endpoint contract `{ idToken }`, session response | Server and Expo client must agree. | Ruling: server contract is authoritative; Expo sends only the Google ID token and stores MoldGuard tokens — cost if wrong: client/server login failure. |
| Task 6 ↔ Task 7 | refresh/logout JSON `{ refreshToken }`, session response | Mobile client consumes session lifecycle endpoints. | Ruling: v1 uses JSON body, not cookies; cost if wrong: secure-storage and transport mismatch. |
| Task 7 ↔ Task 8 | all changed files and checks | Task 8 verifies full branch. | Ruling: no task is complete from a report alone; final checks must run from the current main worktree — cost if wrong: unverified auth. |

| Task | Internal consistency check | Result |
|---|---|---|
| 1 | Files, env outputs, constants, and dependency step agree. | Clean. |
| 2 | Interfaces cover password, JWT, refresh rotation, replay, and session revocation. | Clean; conditional update plus revoked-token lookup is required by the plan. |
| 3 | OTP tests and HMAC/Redis implementation agree; plaintext remains only in email call. | Clean. |
| 4 | Signup verify repeats email/display name/password and local signin uses lockout policy. | Clean. |
| 5 | Single Google audience and no nonce match the approved design. | Clean. |
| 6 | JSON refresh/logout contract matches Task 7 and middleware scope. | Clean. |
| 7 | Expo SDK 58 docs/dependency rules and server contracts are explicit. | Clean. |
| 8 | Verification commands cover server, mobile, Prisma, diff, and review. | Clean. |

Ruling: account deletion policy is documented for future deletion flows, but no deletion route is in the approved endpoint scope; do not add a new destructive endpoint during this plan — cost if wrong: scope expansion and unreviewed destructive behavior.

## Progress

Task 1: complete (commits 54ac867..8c86502, review clean; validation-check fix addressed).
Task 2: complete (commits 27243c2..0141130, review clean; replay fix addressed).
Task 3: complete (commits 3a57145..54f3937, review clean; delivery cleanup and Redis verification path addressed).
Final review: self-review (no subagent tool); no Critical or Important findings.
Task 4: complete (commits 54f3937..d68f9ff, tests: npm --prefix server run test:auth → 36 passed, 0 failed).
Final review: self-review (no subagent tool); the concurrency review finding was fixed with a compare-and-set retry and a regression test.
