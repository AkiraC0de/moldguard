# MoldGuard Server

The backend API for MoldGuard.

It currently provides:

- Account signup and email verification
- Email/password sign-in
- Google sign-in
- Password reset by email
- Change password while signed in
- Session refresh and logout
- Current user profile (`GET /api/auth/me`, bearer token)
- Simulated sensor readings (`GET /api/devices/:deviceId/reading`, bearer token)
- Verification emails through Gmail
- Database and Redis connections

The mobile app in `../app` uses these routes for sign-up, sign-in, Google, password reset, session
refresh, sign-out, and sensor polling.

Database schema, seeding, and agent rules: [docs/DATABASE.md](docs/DATABASE.md).

## Setup

### Requirements

- Node.js and npm
- PostgreSQL
- Redis
- Google OAuth credentials
- A Gmail account authorized to send email

### Install

```bash
cd server
npm install
```

### Configure the server

Create `server/.env`:

```env
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:8081

DATABASE_URL=postgresql://user:password@host:5432/database?schema=public
NEON_URI=postgresql://user:password@host:5432/database?schema=public
REDIS_URL=redis://localhost:6379

AUTH_OTP_SECRET=replace-with-a-random-secret-at-least-32-characters
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters

GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_EMAIL=your-sender@gmail.com
GOOGLE_REDIRECT_URI=your-registered-google-redirect-uri
GOOGLE_GMAIL_REFRESH_TOKEN=your-gmail-refresh-token
```

Keep `.env` private. Do not commit or share it.

## Database

Check the database setup:

```bash
npx prisma validate
```

Apply the existing database changes:

```bash
npx prisma migrate deploy
```

Generate the database client after schema changes:

```bash
npm run prisma:generate
```

## Run the server

Development mode:

```bash
npm run dev
```

Build:

```bash
npm run build
```

Run the build:

```bash
npm start
```

The server checks the database and Redis connection before accepting requests.

## Authentication API

All authentication routes start with:

```text
/api/auth
```

### Sign up

Signup uses two requests. The first request keeps the signup temporarily in Redis. It does not create a PostgreSQL user or password credential.

#### 1. Request a verification code

```http
POST /api/auth/signup/request
```

```json
{
  "email": "user@example.com",
  "displayName": "Example User",
  "password": "a-password-at-least-8-characters"
}
```

The server validates the fields, hashes the password with Argon2id, stores the pending signup temporarily in Redis, and sends a six-digit verification code. The plaintext password is never stored in Redis, logged, or emailed.

#### 2. Verify the signup code

```http
POST /api/auth/signup/verify
```

```json
{
  "email": "user@example.com",
  "code": "123456"
}
```

The verification request must contain only `email` and `code`. Do not send `displayName` or `password` again.

The server verifies that the code belongs to the same pending signup reservation. After successful verification, it creates the `users` and `user_credentials` records in one transaction, removes the temporary signup data, and returns a session.

#### Request another code

```http
POST /api/auth/signup/resend
```

```json
{
  "email": "user@example.com"
}
```

Resending replaces the active code and keeps the pending signup data bound to the new code. If email delivery fails, the matching challenge and pending state are cleaned up. Rate-limit counters remain consumed.

A successful signup returns:

```json
{
  "accessToken": "...",
  "refreshToken": "..."
}
```

### Sign in with email and password

```http
POST /api/auth/signin
```

```json
{
  "email": "user@example.com",
  "password": "a-password-at-least-8-characters"
}
```

A successful sign-in returns a new session.

### Reset a password

Request a reset code:

```http
POST /api/auth/password-reset/request
```

```json
{
  "email": "user@example.com"
}
```

Verify the code first:

```http
POST /api/auth/password-reset/verify
```

```json
{
  "email": "user@example.com",
  "code": "123456"
}
```

The server returns a temporary reset token. Use it on the new-password screen:

```http
POST /api/auth/password-reset/confirm
```

```json
{
  "resetToken": "temporary-reset-token",
  "newPassword": "a-new-password-at-least-8-characters"
}
```

After a successful reset, sign in again. Existing sessions are logged out.

### Change a password while signed in

```http
POST /api/auth/change-password
Authorization: Bearer ***
```

```json
{
  "currentPassword": "the-current-password",
  "newPassword": "a-new-password-at-least-8-characters"
}
```

The route requires a valid access token. It verifies the current password with the same
failed-attempt limit and lockout as sign-in, hashes the new password with Argon2id, and revokes
every active session for the account. A successful change returns:

```json
{
  "message": "Password changed. Please sign in again."
}
```

A wrong current password returns HTTP `401` with `{ "error": "Current password is incorrect" }`.
Passwords are never logged or echoed back.

### Sign in with Google

The client completes Google sign-in first, then sends the Google ID token:

```http
POST /api/auth/google
```

```json
{
  "idToken": "google-id-token"
}
```

The server checks the token before signing the user in or creating a new account.

Google is not automatically linked to an existing email/password account.

### Link Google to an existing account

After signing in with email and password, the user can explicitly connect a Google account:

```http
POST /api/auth/google/link
Authorization: Bearer access-token
```

```json
{
  "idToken": "google-id-token",
  "currentPassword": "a-password-at-least-8-characters"
}
```

To disconnect Google:

```http
POST /api/auth/google/unlink
Authorization: Bearer access-token
```

```json
{
  "currentPassword": "a-password-at-least-8-characters"
}
```

The server requires the current password for both actions. No mobile app changes are included in this server work.

### Refresh a session

```http
POST /api/auth/refresh
```

```json
{
  "refreshToken": "moldguard-refresh-token"
}
```

The server returns a new access token and refresh token.

### Log out

```http
POST /api/auth/logout
```

```json
{
  "refreshToken": "moldguard-refresh-token"
}
```

A successful logout returns HTTP `204`.

### Use an access token

Send the access token with protected requests:

```http
Authorization: Bearer access-token
```

## Email sending

Signup verification and password-reset emails are sent through Gmail automatically.

For other server-generated emails, use the internal sender:

```ts
import { sendEmail } from "./src/services/gmailService.js"

await sendEmail({
  to: "recipient@example.com",
  subject: "Your MoldGuard message",
  text: "Message body",
})
```

There is no public endpoint for sending arbitrary email.

## Sensor readings API

```http
GET /api/devices/:deviceId/reading
Authorization: Bearer <access token>
```

The route requires a valid bearer token, returns `Cache-Control: no-store`, and currently serves a
deterministic simulator that speaks the payload in
[docs/SENSOR_API.md](docs/SENSOR_API.md). There is no device-command endpoint: `power_on` is
observed state, and the mobile app keeps its local power switch as the UI authority.

Polling behavior, readiness (`readingsReadyAt`, ten minutes after pairing), stale/offline handling,
and the exact payload are documented in [docs/SENSOR_API.md](docs/SENSOR_API.md).

Rate limits:

- Authentication routes: 300 requests per 15 minutes per IP.
- Sensor reading route: 2400 requests per 15 minutes per signed-in user. Three pods polling every
  6 seconds use 450 requests per window, so normal polling does not drain the auth budget.

## Common responses

Invalid request data returns HTTP `400`:

```json
{
  "error": "Validation failed",
  "details": []
}
```

Invalid authentication returns HTTP `401`.

Too many requests returns HTTP `429`.

## Testing

Run the server tests (auth suite plus the sensor simulator contract):

```bash
npm test
```

Run only the sensor simulator contract:

```bash
npm run test:sensors
```

Run the sensor rate-limiter tests:

```bash
npx tsx --test src/lib/rateLimiter.test.ts
```

Build the TypeScript server:

```bash
npm run build
```

Check the required authentication secrets without printing them:

```bash
npm run check:env
```

Run the optional live Redis test:

```bash
npm run test:auth:redis
```

The live Redis test uses the dedicated `TEST_REDIS_URL` database. It is safe to use a separate Upstash Redis database for this value. It must not point to the server's main `REDIS_URL`.

The mobile helper checks live in `../app`:

```bash
cd ../app
node --test tests/sensors.test.mjs
node scripts/check-sensor-helpers.mjs
../server/node_modules/.bin/tsx scripts/check-sensor-contract.mjs
```

## Current limitations

- Sensor readings are served by the simulator in `src/services/sensorSimulator.ts`; a real device
  backend must implement the same payload. Device-command and notification APIs are not implemented
  yet.
- The mobile app labels simulator readings, local-only controls, sample analytics, and connection
  modes as preview/sample data. Device settings and notification preferences are stored on the phone
  only; no device-command or push-notification path exists.
- Native Google sign-in requires an Android/iOS OAuth client registered with the app's package/bundle and redirect scheme; the web build works with the Web client.