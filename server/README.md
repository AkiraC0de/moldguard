# MoldGuard Server

The backend API for MoldGuard.

It currently provides:

- Account signup and email verification
- Email/password sign-in
- Google sign-in
- Password reset by email
- Session refresh and logout
- Verification emails through Gmail
- Database and Redis connections

The mobile app is not connected to these routes yet.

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

Request a verification code:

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

Verify the signup code:

```http
POST /api/auth/signup/verify
```

```json
{
  "email": "user@example.com",
  "code": "123456"
}
```

The request endpoint stores the pending signup temporarily in Redis and does not create a database user. The user and password credential are created only after the code is verified. The password is stored temporarily only as an Argon2id hash.

Request another code:

```http
POST /api/auth/signup/resend
```

```json
{
  "email": "user@example.com"
}
```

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

Run the server tests:

```bash
npm run test:auth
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

## Current limitations

- The mobile app is not connected to the authentication API.
- Browser Google OAuth callbacks are not implemented.