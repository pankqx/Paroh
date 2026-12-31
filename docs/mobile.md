# Mobile (Android, iPhone) and the web app

The phone apps are the same React app as the desktop, wrapped with Capacitor (`android/` and `ios/`). They read and write the same vault format, so an entry written on the phone opens unchanged on the computer and the other way round. The same bundle, served from GitHub Pages, is the web app.

## Getting the apps

The **Build phone apps** workflow (`.github/workflows/build-apps.yml`) builds both apps on every pull request into `main`. On every push to `main` it also puts them on the rolling `apps-latest` pre-release, so these links always give the newest build:

- Android: https://github.com/pankqx/Paroh/releases/download/apps-latest/Paroh-android.apk
- iPhone: https://github.com/pankqx/Paroh/releases/download/apps-latest/Paroh-ios-unsigned.ipa
- Web app: https://pankqx.github.io/Paroh/app/ (published by the Website workflow, `pages.yml`)

The website's download section links to all three.

### Android

Open the APK on the phone (Android asks once to allow installs from the browser). The APK is a debug build signed with the fixed, public debug key in `android/app/debug.keystore`, so each new APK installs over the last one. That key is not a secret and must never sign a Play Store build: a store release needs its own key kept out of git, and a `bundleRelease` signing setup.

Locally: install Android Studio (or the Android SDK and Java 21), then run `npm run build:android`. The APK lands in `android/app/build/outputs/apk/debug/`.

### iPhone

The workflow builds on a macOS runner, so no Mac is needed to make the app. Apple only lets signed apps onto a real iPhone, and signing needs an Apple ID:

- **Free Apple ID:** install `Paroh-ios-unsigned.ipa` with Sideloadly or AltStore from a computer; the tool signs it with your Apple ID. It must be refreshed every 7 days.
- **Apple Developer Program (99 USD a year):** sign for a year, use TestFlight, or ship to the App Store. That needs a distribution certificate and provisioning profile added to the workflow as secrets, and an `xcodebuild archive` / `-exportArchive` step in place of the unsigned build.
- **Mac with Xcode:** `npm run build:mobile && npx cap sync ios && npx cap open ios`, pick your team under Signing, and run it on a plugged-in iPhone. `Paroh-ios-simulator.zip` runs in the Xcode simulator.

The workflow also starts the simulator build, checks Paroh keeps running for 25 seconds, and uploads a screenshot (`paroh-ios-simulator.png`).

### Web app

`pages.yml` runs `npm run build:mobile` and publishes `out/mobile` at `/Paroh/app/`. In a browser the vault lives in IndexedDB (Capacitor's web Filesystem), so it stays in that browser on that device. `src/mobile-main/main.ts` asks the browser to keep that storage (`navigator.storage.persist()`) and registers `public/sw.js`, a network-first cache so Paroh opens offline. `public/manifest.webmanifest` lets people add it to the home screen. `npm run dev:mobile` serves the same build locally.

## Where the journal lives

- Android: `Documents/Paroh`.
- iPhone: the app's Documents folder, shown in the Files app as On My iPhone › Paroh › Paroh (`UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` in `ios/App/App/Info.plist`).
- Web: the browser's IndexedDB for the site.

The layout is the same as the desktop vault (`YYYY-MM/YYYY-MM-DD.md`, `.paroh/`, `audio/`, `horizons/`). The search index is rebuilt in memory each time the app starts. `src/renderer/app/shell.ts` tells the screens which of these they run in, for the wording in onboarding and Settings.

## Syncing with your computer

Paroh has no cloud of its own. Point a sync tool you trust at both folders, for example Syncthing (phone `Documents/Paroh` ↔ computer `~/Paroh`). When Paroh comes back to the foreground it re-reads anything the sync tool changed. On an iPhone, copy the folder with the Files app or a sync app that can open it.

**Known limit on Android 11 and newer:** Android only lets an app read files in shared folders that the app created itself. Entries Paroh writes are always readable; entries a sync app copies in from the computer may not be, unless the sync app writes them as the same files Paroh created or the phone grants broader storage access. This has to be checked on a real phone; if it bites, the fix is a folder picker using Android's Storage Access Framework, tracked in `docs/tasks.md`.

## What is desktop-only for now

Export and import, the daily reminder, the AI features (Editor's Note and transcription) and changing the vault folder. The phone's Settings page says so. Writing, mood, habits, to-dos, audio recording, healing prompts, Chapters, Horizons, search and the calendar all work on the phone and the web.

## How it fits together

- `src/mobile-main/main.ts` installs `window.paroh` from `mobileApi.ts`, then starts `src/renderer/main.tsx`.
- `mobileApi.ts` runs `VaultService` and the stores over `CapacitorVaultFs` with `MemoryIndex`.
- `vite.mobile.config.ts` builds `out/mobile`, which `npx cap sync android` / `npx cap sync ios` copy into the native projects. The transcription runtime is swapped for a stub to keep the bundle small.
- `tsconfig.mobile.json` type-checks this bundle without Node types, so anything that pulls `node:` modules into the phone build fails `npm run typecheck`.
