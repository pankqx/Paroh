# AGENTS.md: Paroh, an offline journal and second brain

Instructions for AI coding agents (Claude Code, Codex, Cursor, Copilot and others) working in this repository. People can read it too. It describes the code as it is on `main`; where a file under `docs/` disagrees with the code, the code wins (see "Docs that are out of date" below).

## What this is

Paroh is a calm, offline-first, privacy-first desktop app with journaling at its heart: a daily journal, notes and pages, a calendar, tasks, habits, money, audio logs and a look back. Everything the person writes is plain Markdown (or small JSON files) in a folder they own, the **vault** (`~/Paroh` by default). Nothing leaves the computer unless the person switches a feature on.

- Version 0.1.3 is public on the **Snap Store** (`latest/stable`). Ubuntu is the main target, then Windows, then Android.
- Licence: GPL-3.0-only (`LICENSE`). Product spec: `PRODUCT.md`. User-facing tour: `README.md`. History: `CHANGELOG.md`.

## Stack

- **Electron 44** (desktop shell), built with **electron-vite 5** (Vite 7) and packaged with **electron-builder 26**.
- **React 19 + TypeScript 5.9** for the UI, **Motion** for animation, **lucide-react** for icons, plain CSS files with custom properties (no CSS framework).
- **TipTap 3** (ProseMirror) with `tiptap-markdown` for the journal editor and pages. Notes use Paroh's own line editor (below).
- **yaml** for frontmatter, **node:sqlite** (built into Node, with FTS5) for the desktop search index.
- **@huggingface/transformers** (Whisper, in a web worker) for on-device transcription; a Kokoro voice worker for read aloud.
- **Ollama** on `127.0.0.1` for local AI; **@anthropic-ai/sdk** only for the opt-in Editor's Note, with the person's own key.
- **electron-updater** for self-updates of the .deb, AppImage and Windows builds (the stores update their own copies).
- **Capacitor 8** for the Android and iPhone builds (`android/`, `ios/`); the same bundle is the web app. **Vitest 5** (+ jsdom and axe-core for accessibility), **ESLint 9** with typescript-eslint.

## Run it

```bash
npm ci                 # Node 24, as in CI
npm run dev            # electron-vite dev: the app with hot reload
npm run lint           # ESLint, including the layer rules below
npm run typecheck      # three tsconfigs: node (main+preload), web (renderer), mobile
npm test               # Vitest, tests/**/*.test.ts (node environment)
npm run test:a11y      # axe-core checks on screens (jsdom)
npm run build          # electron-vite build into out/
npm run build:ubuntu   # .deb and .AppImage into dist/
npm run build:snap     # dist/Paroh-<version>-amd64.snap (core22, strict)
npm run build:windows  # NSIS installer
npm run build:msstore  # .appx for the Microsoft Store
npm run dev:mobile     # the phone build in a browser (vault in IndexedDB)
npm run build:android  # debug APK (needs the Android SDK)
```

Set `PAROH_VAULT=/some/folder` to run against a throwaway vault; it overrides the saved vault and skips onboarding. Lint, typecheck and tests must all pass before a PR.

## How the app is put together

Electron runs three kinds of code. Keep each kind in its folder:

| Folder | Runs in | Can use | Job |
|---|---|---|---|
| `src/main/` | Electron main process (Node) | `fs`, `node:sqlite`, Electron APIs, network | Owns the vault, every disk write, the index, AI calls, windows, tray, updates |
| `src/preload/bridge.ts` | Preload (isolated) | `contextBridge`, `ipcRenderer` | Exposes one typed object, `window.paroh`, and nothing else |
| `src/renderer/` | The web page (Chromium) | DOM, React | All UI. Never touches disk; only calls `window.paroh` |
| `src/shared/` | Both | Pure TypeScript | Types, the IPC contract, Markdown parsers and serializers shared by main, renderer and mobile |
| `src/mobile-main/` | Android / iPhone web view, or a browser (web app) | Capacitor | Builds `window.paroh` without a main process (`mobileApi.ts`), then starts the same React app |

Windows are created in `src/main/index.ts` with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. The same renderer bundle serves three windows, picked by the URL hash in `src/renderer/main.tsx`: the main app, `#quick-note` (Ctrl+Alt+N, `src/main/quickNote.ts`) and `#today-panel` (top bar icon or `paroh --today`, `src/main/topBar.ts`). Only one Paroh runs at a time (`requestSingleInstanceLock`); a second launch calls `focusMain()`.

### The path of one action

Every feature follows the same chain. Ticking a task, for example:

1. `src/renderer/features/todo/TaskCard.tsx` calls `toggle(id)` from the hook `src/renderer/hooks/useTasks.ts`.
2. The hook calls `window.paroh.tasks.toggle(id)` inside `settle()` (`hooks/settle.ts`), so a thrown error becomes a `Result`.
3. `src/preload/bridge.ts` sends `ipcRenderer.invoke(IPC.tasksToggle, id)`. Channel names live in `IPC` in `src/shared/ipc-contract.ts` (`domain:action`).
4. `src/main/ipc/daily.ipc.ts` handles the channel with `ipcMain.handle` and calls `TaskStore.toggle`.
5. `src/main/stores/TaskStore.ts` reads `Tasks.md`, changes it, serializes it (`src/shared/listMarkdown.ts`) and writes it through `VaultFs.writeTextAtomic`.
6. The store returns `Result<Task>` (`src/shared/types/Result.ts`: `{ ok: true, value }` or `{ ok: false, error }`). The hook reloads the list and React re-renders.

Stores never throw across IPC: they return `err('plain sentence for the person')`. When the vault itself changes (a new vault folder, an entry edited outside Paroh), main broadcasts `vault:changed` and hooks reload.

### Adding a new call (checklist)

1. Types in `src/shared/types/<Thing>.ts`.
2. A channel name in `IPC` and the method in `ParohApi`, both in `src/shared/ipc-contract.ts`.
3. The method in `src/preload/bridge.ts`.
4. The same method in `src/mobile-main/mobileApi.ts`, or `npm run typecheck` fails (both implement `ParohApi`).
5. A handler in the right `src/main/ipc/*.ipc.ts`, calling a store in `src/main/stores/`.
6. A hook in `src/renderer/hooks/` and the UI in `src/renderer/features/<feature>/`.
7. Tests in `tests/`, mirroring the source path.

### Writing to disk

- Every vault write goes through `VaultFs` (`src/shared/fs/VaultFs.ts`): `NodeVaultFs` on desktop, `CapacitorVaultFs` on the phone. Paths are vault-relative with `/`, checked by `isSafePath`.
- `writeTextAtomic` (desktop: `src/main/vault/atomicWrite.ts`) writes `file.tmp`, fsyncs, reads it back, validates, then renames over the real file. Never write a vault file any other way.
- `VaultService` (`src/main/VaultService.ts`) keeps entries and the index in step: file first, index after. `EntryService` adds SQLite (`index-db/IndexRepository.ts`) and a file watcher for outside edits. The phone uses `MemoryIndex`. Both implement `SearchIndex`; the index is disposable and can always be rebuilt from the files.
- `FolderCache` (`src/main/stores/FolderCache.ts`) remembers parsed files by size and mtime, so a list only re-reads files that changed.
- Unknown frontmatter keys are kept on save (`entry.extra` in `src/main/vault/frontmatter.ts`). Every format carries `schema_version`.

### The vault

```
~/Paroh/
  2026-12/2026-12-20.md        one journal entry per day: YAML frontmatter + Markdown body
  notes/<id>.md                Notes (folder and tags in frontmatter)
  pages/<id>.md                Pages (tree position, cover, properties, trash state in frontmatter)
  databases/  boards/          page databases and boards (boards are in Labs)
  Tasks.md  Habits.md          checklists any Markdown editor can read (Obsidian Tasks style)
  Money.md  Spending.md  Loans.md
  audio/YYYY-MM-DD-HHMMSS.webm audio logs, streamed to disk while recording
  media/{journal,notes,pages,boards}/<owner>/…   photos and videos
  horizons/<area>/             life stories
  .paroh/                      Paroh's own side files: index.db, planner.json, audio.json,
                               note-folders.json, notes/ and pages/ (history), trash/, demo.json,
                               calendar/paroh.ics (for GNOME's clock menu)
```

App settings are **not** in the vault: `settings.json`, `secrets.json` (API key, encrypted with `safeStorage`), `models/` (speech and voice models) and `meaning/` (search-by-meaning index) live in Electron's `userData` folder (`src/main/settings.ts`). Per-device looks (palette, type, page style, panels, nav style) live in `localStorage` (`src/renderer/app/theme.ts`, `devicePrefs.ts`, `panels.ts`).

### The renderer

- `src/renderer/app/App.tsx` holds the `View` union (which screen is open) and the shell: `Sidebar` or `Dock` (Settings → Layout), `TopBar`, `CommandPalette` (Ctrl+K), `AskPanel`, room settings. There is no router library.
- `src/renderer/app/navigation.ts` lists the tools (`TOOLS`), their groups (Write, Plan, Remember) and `LAB_TOOLS` (`boards`, `library`), which stay hidden until Labs is on in Settings.
- `src/renderer/features/<name>/` holds one screen each. `src/renderer/hooks/` holds the data hooks (`useTasks`, `useEntries`, `useVault`, …). `src/renderer/domain/` holds pure logic (dates, streaks, loans, spending, dictation, beautify, daily words): no React, no I/O, enforced by ESLint.
- Keyboard shortcuts: every app-wide shortcut is an action in `domain/shortcuts.ts` (id, label, default keys); `app/keymap.ts` keeps the person's changes in localStorage (`paroh.keymap`) and answers `isShortcut(e, id)` / `shortcutFor(e)`. One listener in `App.tsx` runs them; screens check their own (`save`, `record`, `newTask`) with `isShortcut`. Settings → Keyboard shortcuts (`features/settings/ShortcutsSetting.tsx`) edits them and `app/ShortcutSheet.tsx` is the Ctrl+/ cheat sheet. Never hard-code a key in a tooltip: use `withKeys(text, id)`. A new shortcut is a new entry in `SHORTCUT_ACTIONS`.
- Local AI is retired: `shared/aiFeatures.ts` keeps only Editor's Note, transcription and read aloud; `RETIRED_AI_FEATURES` ids are always off in `main/ai/aiFeatureEnabled.ts`. Do not add Ollama features back.
- Rare screens are `React.lazy` in `App.tsx` (`SCREENS`) and prefetched after start; a new big screen should join them. Layout prefs (window buttons side, page frames `paroh.layout.frames`, opening animation `paroh.splash`) live in `app/devicePrefs.ts`; Framed styles are the `.app.framed` rules at the end of `shell.css`.
- Styles: `src/renderer/styles/tokens.css` defines the design tokens for each palette (`paper` is the default; also snow, night, forest, sage, ocean, dusk, filament, pixels). Every other CSS file uses the tokens.
- Editors:
  - Journal: `features/editor/EntryEditor.tsx`, TipTap with `contentExtensions.ts` (StarterKit, task lists, highlight, colour, media block, wikilinks) and Markdown in and out through `tiptap-markdown`. Autosave about 2 s after typing stops (`useAutosave.ts`).
  - Pages: `features/pages/`, TipTap with `editor/pageExtensions.ts` (tables, callouts, toggles, columns, maths with KaTeX, databases, embeds, flow previews, slash menu).
  - Notes: `features/notepad/blockEditor.ts`, Paroh's own editor where each line is a small `contentEditable` field. Editing rules are pure functions in `domain/noteEditing.ts`; the Markdown round trip is `shared/noteMarkdown.ts`. Source view is a plain textarea (`SourceEditor.tsx`); Split shows `NotePreview.tsx` beside it.
- Flow diagrams (`shared/flowDiagram.ts`) turn lines like `Idea -> {Ready?} -yes-> (Ship)` into SVG, offline.

### AI and voice (all off until switched on, one switch per feature)

- `src/main/ai/aiFeatureEnabled.ts` reads `settings.aiFeatures[id]`; a missing key means off. Check the switch in main before any AI work.
- Local models: `OllamaClient.ts` only ever talks to a loopback address. `LocalAiService` (Notepad tools, "make it beautiful" polish), `LocalAiHub` (Ask Paroh, week summary, code help, mind maps) and `MeaningIndex` (search by meaning, vectors stored in `userData/meaning/`). `tools/fake-ollama.mjs` is a stand-in Ollama for tests.
- Transcription and dictation: `features/transcription/whisper.worker.ts` runs Whisper in a web worker. Model files are downloaded once into `userData/models/` by `SpeechModelStore` and served to the page through the read-only `paroh-model://` scheme registered in `src/main/index.ts`. Read aloud uses the system voices or the Kokoro worker (`features/voice/`).
- `onnxruntime-node` and `sharp` are replaced by empty stubs in `tools/stubs/` (`overrides` in `package.json`): models run in the browser runtime, so the native builds are never needed. Don't remove the stubs.
- Cloud: only Editor's Note in Look back (`EditorsNoteService.ts`, `CloudAIProvider.ts`), with the person's own Anthropic key. Nothing else may call a cloud service.
- "Make it beautiful" without a model is pure rules in `domain/beautify.ts`.

## Build, release and the stores

- `.github/workflows/ci.yml`: lint and typecheck, then tests on Ubuntu **and** Windows, then accessibility, on every PR and push to `main`.
- `.github/workflows/build-ubuntu.yml`: builds the .deb, AppImage and snap, installs each on a clean runner and checks Paroh starts. `build-windows.yml` builds Windows. `build-apps.yml` builds the Android APK and, on a push to `main`, puts it on the rolling `apps-latest` pre-release (a stable download link, see `docs/mobile.md`); `ios/` is kept but not built in CI. `pages.yml` checks and publishes `site/` to GitHub Pages (https://pankqx.github.io/Paroh/), with the web app (the phone build) at `/Paroh/app/`.
- `.github/workflows/release.yml` runs on a tag `v*`:
  1. Fails unless the tag equals `v` + `version` in `package.json`.
  2. Creates a **draft** GitHub Release and uploads the .deb, AppImage, Windows installer and `latest-linux.yml` / `latest.yml` (read by electron-updater).
  3. Builds the snap and, when the `SNAPCRAFT_STORE_CREDENTIALS` secret exists, uploads it to the Snap Store **edge** channel.
  4. Builds the Microsoft Store `.appx` as an artifact when the `MSSTORE_*` repository variables exist.
- Shipping a version: update `CHANGELOG.md`, `npm version X.Y.Z --no-git-tag-version`, merge to `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`. Test the edge snap (`sudo snap refresh paroh --edge`), then promote it by hand: `snapcraft promote paroh --from-channel edge --to-channel stable`, or the Releases page on snapcraft.io. Publish the GitHub draft by hand too. Full steps: `docs/release-plan.md` → Publishing a version, and `docs/snap-store.md`.
- Never reuse a version number, and never delete `latest-linux.yml` / `latest.yml` from a published release.
- The snap is `core22`, strict, with plugs `audio-record`, `camera` and `removable-media` (`electron-builder.yml`). `audio-record` and `camera` need `sudo snap connect` until the store grants auto-connect.

## Gotchas (each one cost a bug)

- **Generic class names clash.** `.page` is a whole screen (`shell.css`), `.timeline` is the Horizons canvas (`app.css`). A modifier such as `page` on a tab, or a screen called `timeline`, picks up those rules (the Notes tabs grew to 150 px this way). Prefix modifiers (`is-page`) and give screens their own name (`journal-timeline`).

- **No native dialogs.** `window.confirm`, `alert` and `prompt` open GTK dialogs that can crash the snap. Use `askConfirm` / `showNotice` from `src/renderer/app/confirmQueue.ts` (drawn by `ConfirmHost`). ESLint blocks the native ones.
- **Snap home.** Inside a snap `HOME` is `~/snap/paroh/<rev>`. The vault uses `SNAP_REAL_HOME` (`realHome()` in `settings.ts`). Paroh can't write to `~/.config` there, so the GNOME calendar file stays in `.paroh/calendar/` and the person links it with one command (`topBar.ts`).
- **Second launch.** Opening Paroh from the app grid while it runs in the background must show and focus the window, not only focus a hidden one (`focusMain()` in `index.ts`, fixed in 0.1.3).
- **Own window buttons.** The window is frameless on Linux and Windows, with Paroh's own red, yellow and green buttons (`windowFrame.ts`, `WindowControls.tsx`), because Wayland and the snap often showed no title bar. The top bar and the sidebar head are the drag areas.
- **AppImage sandbox.** On Ubuntu 24.04+ an AppImage starts with `--no-sandbox` only when AppArmor blocks user namespaces (`linuxSandbox.ts`).
- **Spellcheck stays offline.** Dictionaries ship in `assets/dictionaries` and the download URL points nowhere (`spellcheck.ts`).
- **Crashes.** `crashGuard.ts` logs uncaught main-process errors and reloads a dead page a limited number of times; screens sit inside an `ErrorBoundary`.
- **Layer rules in ESLint.** Renderer code may not import `electron`, `node:*`, `fs` or `src/main/**`; `renderer/domain/` may not import React or features. Fix the design rather than silencing the rule.
- **Mobile parity.** A new `ParohApi` method needs a matching one in `mobileApi.ts` (it may return an error saying the feature is desktop-only).
- **Desktop-only controls.** Voice typing, the quick-note window and the neural voice don't exist on the phone or the web; screens hide them with `hasVoiceTyping()` / `hasNeuralVoice()` from `app/shell.ts` instead of offering a dead end. On the web, files the person saves (an export, a board picture) go through `MobileOptions.download` as browser downloads, because the vault is in IndexedDB. In a browser, Capacitor returns UTF-8 files as text, so read text files with `readText`.
- **Privacy in logs.** Never log what a person wrote. Log the operation and the error only.
- **PR descriptions.** The PR tool may append a "Generated by …" line. Remove it (owner rule below).

## Tests

`tests/` mirrors `src/`: `tests/main` (stores, vault, index, AI, updates, settings, window frame), `tests/renderer` (domain logic, the editors' Markdown round trips, navigation, panels), `tests/mobile` (the mobile API over a fake filesystem) and `tests/a11y` (axe-core on screens, jsdom). Main-process tests use real temporary folders, not mocks. On 20 Dec 2026: 69 files and 533 tests in `npm test`, 28 tests in `npm run test:a11y`, all passing. Add tests for any new store, parser or domain rule.

## Docs that are out of date

The `docs/` folder began as planning documents and is not all current. Trust the code over these:
- `docs/architecture.md` and `docs/testing.md` mention `renderer/application/`, an event bus and `tests/fixtures/`, which don't exist. Hooks reload after each call, and main broadcasts `vault:changed`.
- `docs/project-state.md` still says version 0.1.0.
- `docs/publishing.md` says to replace a placeholder licence; it is GPL-3.0 now.
- `electron-builder.yml` and `release.yml` point to `docs/releasing.md`, which doesn't exist; the steps are in `docs/release-plan.md`.

## Layout

- `src/main/`: main process. `index.ts` (start-up, windows, protocol, wiring), `ipc/` (handlers), `stores/` (one per kind of data), `vault/` (atomic write, frontmatter, files), `index-db/` (SQLite and memory index), `ai/` (Ollama, speech model store, meaning index, Claude), plus `settings.ts`, `updates.ts`, `topBar.ts`, `quickNote.ts`, `reminders.ts`, `windowFrame.ts`, `crashGuard.ts`, `spellcheck.ts`.
- `src/preload/`: `bridge.ts` (the `window.paroh` object) and `api.d.ts` (its global type).
- `src/renderer/`: `app/` (shell, navigation, theme, panels, confirm queue), `features/` (screens), `hooks/`, `domain/`, `components/`, `styles/`.
- `src/shared/`: `ipc-contract.ts`, `types/`, `fs/VaultFs.ts`, the Markdown formats (`listMarkdown`, `noteMarkdown`, `moneyMarkdown`, `spendingMarkdown`, `loansMarkdown`, `ledgerMarkdown`), `flowDiagram.ts`, `recurrence.ts`, `wikilinks.ts`.
- `src/mobile-main/`: the Capacitor entry and `mobileApi.ts`.
- `tests/`: as above. `tools/`: `check-site.mjs`, `fake-ollama.mjs`, `stubs/`.
- `assets/`: healing prompts, daily openers, spellcheck dictionaries. `build/`: icons and Store tiles.
- `site/`: the public website (plain HTML, CSS and JS; no build step). `docs/`: design and planning notes. `references/`: design reference images. `android/` and `ios/`: the Capacitor projects. `vault/`: a local dev vault, ignored by git.

## Project rules

- Offline and private by default: no analytics, no telemetry, nothing leaves the device unless the person turns that one feature on.
- The person's writing must never be lost: atomic writes only, keep unknown frontmatter, never rewrite a file the person didn't change.
- Plain words in the UI and in error messages. Calm, minimal design; use the tokens in `tokens.css` instead of new colours.
- Keyboard and screen reader friendly (`docs/accessibility.md`); run `npm run test:a11y` when you change a screen.

## Owner rules (same in every one of Pankaj's repos)

### Git identity: hard rule
- Author every commit as the owner only:
  ```bash
  git config user.name "pankqx"
  git config user.email "pankqx@gmail.com"
  ```
- Never commit with `17rhytms@gmail.com` or any other email.
- No `Co-Authored-By` lines, no "Generated with ..." lines, no AI or tool names and no session links in commit messages, PR titles or PR descriptions.
- Small commits with plain messages that say what changed. Never push a broken build to `main`.

### Safety
- Never commit secrets: `.env` files, API keys, tokens, service-role keys, passwords. Keep `.env.example` (if any) up to date with the names only.
- Do not commit `node_modules/`, build output, caches or editor junk.
- Do not add a dependency without saying what it does and why it is needed.

### Working with Pankaj
- Pankaj rebuilds and extends these projects himself with his private build guides. When he asks how something works or asks for help with a step, explain it in plain English and give a hint first. Write the full solution only when he asks for it.
- Prefer readable code over clever code. Add a short comment where the reason is not obvious.
- Update the README and this file when setup, behaviour or the release flow changes.
