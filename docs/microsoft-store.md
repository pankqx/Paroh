# Putting Paroh on the Microsoft Store

Paroh goes to the Store as an MSIX package (`.appx`). The account is free for individual developers, and the Store
signs MSIX packages itself, so no code-signing certificate is needed. The Store updates installed copies, and
Paroh's own updater stays off in them (`process.windowsStore`, src/main/updates.ts).

## 1. Account (once)

storedeveloper.microsoft.com → **Get started for free → Individual developer** → sign in with a Microsoft account →
identity check (government ID and a selfie) → profile. Microsoft's guide says this entry point is the one without a
registration fee.

## 2. Reserve the name

Partner Center → Apps and games → **New product → MSIX or PWA app** → reserve `Paroh`.

## 3. Copy the identity

Your app → Product management → **Product identity**:

| Partner Center | Where it goes |
| --- | --- |
| Package/Identity/Name | `appx.identityName`, or repository variable `MSSTORE_IDENTITY_NAME` |
| Package/Identity/Publisher (`CN=…`) | `appx.publisher`, or `MSSTORE_PUBLISHER` |
| Package/Properties/PublisherDisplayName | `appx.publisherDisplayName`, or `MSSTORE_PUBLISHER_DISPLAY_NAME` |

## 4. Build

- **On GitHub:** add the three repository variables (Settings → Secrets and variables → Actions → Variables). Every
  version tag then builds `Paroh-<version>-x64.appx` as the `paroh-msstore` artifact of the Release run.
- **On Windows:** put the values in `electron-builder.yml` under `appx:`, then `npm ci && npm run build:msstore`.

The Build Windows workflow also builds an `.appx` with test values, only to show it still builds; that one can't be
submitted. Tile logos are in `build/appx`.

## 5. Test

An unsigned `.appx` doesn't install by double-click. Test features with the normal installer
(`Paroh-Setup-<version>.exe`, `docs/windows-qa.md`), then test the Store build itself through a **Private audience**
submission.

## 6. Submit

- Pricing and availability: Free; visibility **Private audience** for the first round.
- Properties: Productivity; privacy policy https://pankqx.github.io/Paroh/privacy.html.
- Age ratings questionnaire.
- Packages: the `.appx`.
- Store listing: description, at least one screenshot (1366×768 or larger), logos.
- Submission options: explain **runFullTrust** (Paroh is a desktop Electron app).

After certification, switch visibility to public and submit again. For each new version: bump `version`, build a new
`.appx`, new submission.

## Not chosen: submitting the .exe

The Store also lists plain `.exe`/`.msi` installers, but they must be Authenticode-signed by you first. For an
individual outside the USA and Canada that means a paid OV certificate; MSIX needs none.
