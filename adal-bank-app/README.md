# Adal Bank – mobile app

iOS and Android banking app built with Expo (SDK 58) and React Native.

It currently runs against an **on-device mock backend**, so the whole app works
end to end with simulated money. When the real backend exists (your own API in
front of a Banking-as-a-Service provider), set one environment variable and the
app talks to it instead. No screen changes are needed.

## Features

- Open an account (current account with £500 arranged overdraft + Easy Access Saver)
- Sign in with password, lock with Face ID / Touch ID / fingerprint
- Auto-lock after 2 minutes in the background; balances hidden in the app switcher
- Home: total balance (tap the eye to hide it), accounts, recent activity
- Account: balance/available, sort code and account number, transaction search and filters, grouped by day
- Move money between your own accounts or to another Adal customer
- Pay saved payees (any UK sort code / account number), with categories
- Every payment has a review step, fraud warning, biometric approval (if on) and an idempotency key so a retry never pays twice
- Daily payment limit (£10,000) and per-payment limit (£25,000)
- Open a savings account or Cash ISA, rename, close (when empty)
- Freeze / unfreeze debit card
- Insights: money in/out and spending by category over 7/30/90 days
- CSV statement export via the share sheet
- Change password (signs out other devices)
- Light and dark mode; accessible labels on all controls

## Project layout

```
src/
  app/                 Screens (Expo Router: each file is a route)
    (auth)/            Welcome, sign in, register
    (app)/(tabs)/      Home, Payments, Insights, Profile
    (app)/             Account, transaction, transfer, pay, new payee, open account, change password
    lock.tsx           Biometric lock screen
  api/
    types.ts           The BankApi contract the backend must implement
    mockServer.ts      On-device mock backend (used when EXPO_PUBLIC_API_URL is unset)
    httpApi.ts         HTTPS client for the real backend (REST endpoints documented in the file)
  auth/                Session, biometrics, auto-lock, secure token storage
  core/bank.ts         Banking rules: money maths, validation, limits, ledger
  ui/                  Theme and components
tests/                 Unit tests for the banking rules and mock server
```

## Run it

```bash
npm install
npm test            # 22 tests
npm run typecheck
npx expo start      # then press i (iOS simulator) or a (Android), or scan the QR code
```

Face ID and secure storage need a development build rather than Expo Go:

```bash
npx eas-cli@latest build --profile development --platform ios   # or android
```

## Publishing to the App Store and Google Play

You need:

| | Apple App Store | Google Play |
|---|---|---|
| Account | Apple Developer Program, $99/year. Enrol as an **organisation** (needs a D-U-N-S number), not as an individual: Apple requires financial apps to come from the company | Google Play Console, $25 one-off. Register as an **organisation** |
| Mac needed? | No: EAS builds and signs in the cloud | No |

**No computer?** Build and submit from GitHub instead: see [docs/ci-builds.md](docs/ci-builds.md).

Steps from a computer:

1. **Set your identifiers** in `app.json`: `ios.bundleIdentifier` and `android.package` are set to `com.adalbank.app`. Change them now if you own a different domain: they can't be changed after the first store upload.
2. **Create an Expo account** and link the project:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```
3. **Build** (EAS creates the signing certificates and keystore for you):
   ```bash
   npm run build:ios
   npm run build:android
   ```
4. **Submit**:
   ```bash
   npm run submit:ios       # uploads to App Store Connect / TestFlight
   npm run submit:android   # uploads to Play Console internal testing track as a draft
   ```
   For Android, the very first upload must be done by hand in Play Console. After that, create a Google service-account key and let `eas submit` upload.
5. **Store listings**: screenshots (6.7" and 6.5" iPhone; phone for Play), description, privacy policy URL, support URL, the App Privacy / Data safety forms, and a demo login for the reviewers.

### Before a public release

Apple (App Review Guideline 3.2.1(viii) and 5.1.1) and Google (Financial Services policy) only accept banking apps from the regulated institution or its authorised partner. Until Adal Bank (or your BaaS partner, under its licence) is authorised, **use TestFlight and Play internal testing only**. A public listing of a bank that isn't authorised will be rejected, and in the UK, holding deposits without authorisation is an offence.

What the real backend needs before launch:

- A licensed partner (BaaS / EMI) for accounts, Faster Payments and cards, plus Confirmation of Payee
- Server-side authentication (Argon2id password hashing, short-lived tokens, device binding) and Strong Customer Authentication for payments
- KYC/AML onboarding (ID and liveness check), sanctions screening and transaction monitoring
- Implement the endpoints listed at the top of `src/api/httpApi.ts`, then build with:
  ```bash
  EXPO_PUBLIC_API_URL=https://api.yourdomain.com npm run build:ios
  ```
  or set it in `eas.json` under `build.production.env`.

## Security notes

- Session tokens are kept in the iOS Keychain / Android Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`)
- Android backups are disabled (`allowBackup: false`) so data can't be pulled from a backup
- Without biometrics, sessions are not kept across app launches
- The mock server hashes passwords with PBKDF2-SHA256, locks an account for 15 minutes after 5 failed sign-ins, gives the same error for unknown users and wrong passwords, and checks account ownership on every request
- CSV statements neutralise spreadsheet formula injection
