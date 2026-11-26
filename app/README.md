# MoldGuard Mobile

An Expo and React Native prototype for pairing MoldGuard pods, viewing room readings, and managing alerts.

## Setup

1. Install [Git](https://git-scm.com/downloads) and [Node.js 24 LTS](https://nodejs.org/en/download), version 24.3 or later in the 24.x series. npm comes with Node.js.
2. Accept the GitHub collaborator invitation and use that account to clone the repository.
3. Run these commands in a terminal:

```sh
git clone https://github.com/gorjess-cloud/moldguard-mobile.git
cd moldguard-mobile
npm ci
npm run web
```

Open the local URL Expo prints, usually `http://localhost:8081`. Press Ctrl+C to stop the server.

## Android and iOS

- **Physical phone:** If Expo Go supports the project's Expo SDK 58, run `npm start`, put both devices on the same Wi-Fi network, and scan Expo's terminal QR code. If the local connection is blocked, try `npx expo start --tunnel`.
- **Android emulator:** Install [Android Studio](https://developer.android.com/studio), start a virtual device, and run `npm run android`.
- **iOS simulator:** On macOS with Xcode installed, run `npm run ios`.
- If Expo Go uses a different SDK, use a [development build](https://docs.expo.dev/develop/development-builds/introduction/) for this project.

## Demo accounts

| Account | Email | Password |
| --- | --- | --- |
| Existing pods | `demo@example.com` | `MoldGuardDemo26!` |
| Empty account | `new@example.com` | `MoldGuardNew26!` |
| Onboarding test | `tour@example.com` | `MoldGuardTour26!` |

These are built-in prototype accounts. Pairing, Bluetooth, location, Wi-Fi setup, and sensor readings are simulated. Use a sample Wi-Fi password of 8–20 characters. A newly paired pod shows its first sample reading after 10 minutes. Profile and device changes are stored locally per account. Setup requires no backend or environment variables.

## Troubleshooting

- To reset Metro's cache, stop Expo and run `npx expo start --clear`.
- If npm reports an unsupported engine, check `node --version` against the requirement above.
- If GitHub refuses access, verify you accepted the collaborator invitation and signed in with the invited account.
