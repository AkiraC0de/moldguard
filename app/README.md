# MoldGuard Mobile

An Expo and React Native prototype for pairing MoldGuard pods, viewing room readings, and managing alerts. Accounts are real: email sign-up with a six-digit verification code, password sign-in, Google sign-in, session refresh, sign-out, and password reset all talk to the MoldGuard auth server in `../server`.

## Setup

1. Install [Git](https://git-scm.com/downloads) and [Node.js 24 LTS](https://nodejs.org/en/download), version 24.3 or later in the 24.x series. npm comes with Node.js.
2. Clone the repository and install the app:

```sh
git clone https://github.com/AkiraC0de/moldguard.git
cd moldguard/app
npm ci
cp .env.example .env.local
```

3. Fill in `app/.env.local`:

| Variable | Meaning |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Auth API base URL. Use `http://localhost:3001` on the same machine, or `http://<your-computer-LAN-IP>:3001` for a phone. |
| `EXPO_PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth **Web** client ID. Must be the same client the server verifies ID tokens against. |
| `EXPO_PUBLIC_GOOGLE_REDIRECT_URI` | Must exactly match an Authorized redirect URI on that Google client. For web demos register `http://localhost:3000`. |

4. Start the auth server (see `../server/README.md`), then run the app:

```sh
npm run web
```

Open the URL Expo prints. For the Google redirect to match, run the web build on port 3000: `npx expo start --web --port 3000`.

## Quality checks

Run these before shipping a change:

```sh
npm run typecheck   # TypeScript, no emit
npm run lint        # ESLint via eslint-config-expo
npm test            # Node test runner (tests/*.test.mjs)
npx expo-doctor     # Expo project health checks
```

## Signing in

- **Create an account:** enter a display name, email, and password (8+ characters), accept the terms, then enter the six-digit code sent to that email.
- **Google:** tap the Google button. On the web build this redirects to Google and back; the server verifies the ID token audience before creating a session. Native builds need an Android/iOS OAuth client registered with the app's package/bundle and redirect scheme.
- **Forgot password:** request a code, verify it, and choose a new password.
- Sessions are stored in `expo-secure-store` on native and local storage on web. Access tokens last 15 minutes and are refreshed automatically; signing out revokes the refresh token on the server.

Pairing, Bluetooth, location, Wi-Fi setup, and sensor readings are still simulated. A newly paired pod shows its first sample reading after 10 minutes. Profile and device changes are stored locally per account.

## Android and iOS

- **Physical phone:** If Expo Go supports the project's Expo SDK 58, run `npm start`, put both devices on the same Wi-Fi network, and scan Expo's terminal QR code. If the local connection is blocked, try `npx expo start --tunnel`.
- **Android emulator:** Install [Android Studio](https://developer.android.com/studio), start a virtual device, and run `npm run android`.
- **iOS simulator:** On macOS with Xcode installed, run `npm run ios`.
- If Expo Go uses a different SDK, use a [development build](https://docs.expo.dev/develop/development-builds/introduction/) for this project.

### Android networking

Release builds no longer allow cleartext HTTP. Point `EXPO_PUBLIC_API_URL` at an HTTPS endpoint when producing a release build. Local development is unaffected: the generated debug and debugOptimized manifests explicitly allow cleartext traffic, so `npm run android` and development builds can still reach `http://<your-computer-LAN-IP>:3001`. The web build runs in the browser and is unaffected.

If you already generated a local `android/` directory before this change, regenerate it once with `npx expo prebuild --platform android --clean` so the release manifest drops the old cleartext setting. The directory is generated and not tracked by Git.

## Troubleshooting

- To reset Metro's cache, stop Expo and run `npx expo start --clear`.
- If npm reports an unsupported engine, check `node --version` against the requirement above.
- "Cannot reach MoldGuard servers" means the auth server is not running or `EXPO_PUBLIC_API_URL` points at the wrong host.
- If GitHub refuses access, verify you accepted the collaborator invitation and signed in with the invited account.
