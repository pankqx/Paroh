# Mobile (Android, iPhone) and the web app

The phone apps are the same React app as the desktop, wrapped with Capacitor (`android/` and `ios/`). They read and write the same vault format, so an entry written on the phone opens unchanged on the computer and the other way round. The same bundle, served from GitHub Pages, is the web app.

## Getting the apps

The **Build Android** workflow (`.github/workflows/build-apps.yml`) builds the APK on every pull request into `main`. On every push to `main` it also puts it on the rolling `apps-latest` pre-release, so these links always give the newest build:

- Android: https://github.com/pankqx/Paroh/releases/download/apps-latest/Paroh-android.apk
- Web app: https://pankqx.github.io/Paroh/app/ (published by the Website workflow, `pages.yml`); on an iPhone, open it in Safari and use Share › Add to Home Screen

The website's download section links to both.

### Android

Open the APK on the phone (Android asks once to allow installs from the browser). The APK is a debug build signed with the fixed, public debug key in `android/app/debug.keystore`, so each new APK installs over the last one. That key is not a secret and must never sign a Play Store build: a store release needs its own key kept out of git, and a `bundleRelease` signing setup.

Locally: install Android Studio (or the Android SDK and Java 21), then run `npm run build:android`. The APK lands in `android/app/build/outputs/apk/debug/`.

### iPhone

For now the iPhone is served by the web app. `ios/` is a ready Capacitor iOS project (Swift Package Manager, Paroh icon, Files app access) kept for later. To build it, add a `macos-latest` job to `build-apps.yml` (free on a public repository): `npm ci && npm run build:mobile && npx cap sync ios`, then `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphoneos CODE_SIGNING_ALLOWED=NO build` and zip `App.app` into `Payload/` as an `.ipa`. Installing it on a phone needs an Apple ID: a free one with Sideloadly or AltStore (refreshed every 7 days), or the paid Apple Developer Program for TestFlight and the App Store.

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
