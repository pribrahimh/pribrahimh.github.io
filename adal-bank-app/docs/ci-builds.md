# Building Adal Bank from GitHub (no computer needed)

The workflow `.github/workflows/adal-bank-build.yml` builds the app on Expo's
servers (EAS) and can upload it to TestFlight and Google Play. You start it
from the GitHub website or app.

> The **Run workflow** button only appears once the workflow file is on the
> repository's default branch (`main`). Merge the `claude/adal-bank-app-maw798`
> branch first.

Every setting below lives in **GitHub → repository → Settings → Secrets and
variables → Actions**. That page has a **Secrets** tab (hidden values) and a
**Variables** tab (visible values). Never paste a secret into a chat or a commit.

## Stage 1: Android test build (only needs a free Expo account)

1. Create an account at expo.dev.
2. On expo.dev, open **Account settings → Access tokens → Create token**. Copy it.
3. In GitHub, add:
   | Tab | Name | Value |
   |---|---|---|
   | Secrets | `EXPO_TOKEN` | the token from step 2 |
   | Variables | `EXPO_ACCOUNT` | your Expo username (or organisation name) |
4. Go to **Actions → Adal Bank app build → Run workflow** and choose platform `android`, profile `preview`.
5. The run takes about 2 minutes. The build itself then runs on Expo (10–20 minutes on the free tier). The run summary links to it. When it's done, open the link on an Android phone and install the `.apk`.

The first run creates the `adal-bank` project on your Expo account and an
Android signing key. EAS stores that key: **don't delete it**, because Google
Play needs every update signed with the same key.

## Stage 2: iOS builds (needs Apple Developer Program membership)

EAS needs an App Store Connect API key so it can create your signing
certificate and provisioning profile without someone typing an Apple password.

1. In App Store Connect, go to **Users and Access → Integrations → App Store Connect API → Team Keys**, then generate a key with **Admin** access.
2. Download the `.p8` file. Apple only lets you download it once, so keep it somewhere safe.
3. Note the **Key ID** and the **Issuer ID** shown on that page.
4. Find your **Team ID** on developer.apple.com, under **Account → Membership details**.
5. In GitHub, add:
   | Tab | Name | Value |
   |---|---|---|
   | Secrets | `ASC_API_KEY_P8` | the whole contents of the `.p8` file, including the BEGIN/END lines |
   | Variables | `ASC_KEY_ID` | Key ID |
   | Variables | `ASC_ISSUER_ID` | Issuer ID |
   | Variables | `APPLE_TEAM_ID` | Team ID |
6. Run the workflow with platform `ios` and profile `production`.

## Stage 3: Upload automatically (submit)

**iPhone → TestFlight**
1. In App Store Connect, go to **Apps → + → New App**. Choose iOS, name it "Adal Bank", and pick bundle ID `com.adalbank.app` (it appears after the first iOS build). Use SKU `adal-bank`.
2. Open **App Information** and copy the **Apple ID** (a number).
3. Add the variable `ASC_APP_ID` with that number.
4. Run the workflow with `ios`, `production` and **submit** ticked. The build appears in TestFlight once Apple has processed it.

**Android → Play internal testing**
1. Google requires the first upload to be done by hand. Build `android` / `production`, download the `.aab` from the expo.dev link, then in Play Console go to **Adal Bank → Testing → Internal testing → Create new release** and upload it.
2. Create a Google Cloud service account, give it access in **Play Console → Users and permissions** (release permissions for this app), and download its JSON key.
3. Add the secret `GOOGLE_SERVICE_ACCOUNT_JSON` with the whole JSON file contents.
4. From then on, run the workflow with `android`, `production` and **submit** ticked. Releases arrive in internal testing as drafts, so you roll them out yourself.

## What the workflow does

1. Checks that the settings it needs are present, and stops with a clear message if one is missing
2. Installs dependencies, runs the tests and the typecheck (a failing test stops the build)
3. Links the Expo project (`eas init --account $EXPO_ACCOUNT`)
4. Starts the EAS build without waiting (`--no-wait`). With submit ticked, EAS uploads automatically when the build finishes (`--auto-submit`)

Each production build bumps the build number automatically (`autoIncrement` in `eas.json`).
