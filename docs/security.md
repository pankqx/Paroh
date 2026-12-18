# Security

> This expands `architecture.md`'s Security Architecture section into implementation-level detail. That section stays authoritative for philosophy; this file is where philosophy meets specifics. Keep them in sync — if one changes, check the other the same day.

---

## Threat Model (detailed)

| Threat | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Malicious/buggy future plugin reading vault content it shouldn't | Medium (once plugins exist) | High | Plugin code runs renderer-side under `contextIsolation`; all vault access routes through the same `VaultAdapter` IPC contract as core, no direct `fs`/network access ever granted |
| Renderer-side XSS via pasted/untrusted content (e.g., pasted HTML) | Medium | Medium | All pasted content sanitized down to supported Markdown-representable formatting before entering Tiptap's document model; no raw HTML persisted or rendered |
| Cloud AI backend receiving more data than intended | Low, but high impact if it happens | High | Per-feature `AIProvider` binding (`architecture.md`); each cloud call constructed explicitly with only the data that feature needs, never a full-vault dump |
| Credential/API key exposure (once cloud AI ships) | Low | Medium | API credentials stored via the OS keychain (Electron `safeStorage`, not a plaintext config file), accessed only from the main process, never exposed to the renderer. On a Linux desktop with no keyring service, the key is stored base64-obscured in an owner-only (0600) file and Settings tells the person so. |
| Local malware/compromised OS reading vault files directly | Out of scope | N/A | Explicitly not defended against — see `architecture.md`; full-disk encryption is the user's/OS's responsibility |
| Physical access to an unlocked machine | Out of scope | N/A | Same as above — Paroh is not a security product |

## Renderer Isolation (implementation specifics)

```
contextIsolation: true
nodeIntegration: false
sandbox: true
webSecurity: true  // never disabled, even for local file loading — use custom protocol handlers instead
```

The `contextBridge` surface (`preload/bridge.ts`) exposes a finite, explicit set of typed functions — never a generic passthrough like `ipcRenderer.invoke` exposed directly. Every exposed function is reviewed as a security surface, not just a convenience API, when added.

## Main Process Responsibilities

Owns: all `fs` access (via `VaultAdapter` only), all SQLite access, all outbound network calls (cloud AI, when enabled), all credential storage. The main process validates every IPC request's shape against `shared/ipc-contract.ts` before acting on it — a malformed or unexpected request is rejected, not best-effort handled.

## Path Traversal Protection

`VaultAdapter` resolves and validates every path against the configured vault root before any read/write — `../../etc/passwd`-style traversal attempts (whether from a bug or, eventually, malicious plugin input) are rejected outright, not sanitized-and-continued.

## Consent Model (implementation)

Each `AIProvider`-backed feature has its own boolean in `AppSettings.aiFeatures` (`feature-specifications.md` §12), defaulting to `false`. Enabling one:
1. Shows the exact data that will be sent (e.g., "this month's entry text, mood values, and tags — not audio, not other months")
2. Requires an explicit toggle action, never a bundled "accept all" consent screen
3. Is independently revocable at any time, and revoking takes effect on the next action, not requiring a restart

Writing AI (`notepad-ai`, which runs the Notepad tools and the journal's Make it beautiful) follows the same rule. It is off by default, main checks the switch on every run, and it only ever talks to Ollama on a loopback address (`OLLAMA_HOST` is honoured only if it points at loopback). Only the title and the lines being rewritten are sent; photos, videos and code blocks in a journal entry are never sent. On-device dictation sits under the `transcription` switch with the speech model.

Paroh 2's local AI adds three switches with the same rules: `ask-notes` (Ask Paroh, the meaning index, Library's By meaning), `code-help` (Pages code blocks) and `board-ai` (AI mind map). Main checks the switch on every call, every request goes to Ollama on loopback, and inputs are capped (`AI_LIMITS`: question 2,000 characters, code 20,000, idea 500; model names must match `^[\w.:/-]{1,120}$`). The meaning index is derived data in the app folder, never the vault, and Settings removes it with Forget the index. `read-aloud` only allows the one-time voice download: the Kokoro model and voices from Hugging Face (checked for size, like the speech model), and misaki's dictionaries from GitHub at a pinned commit, checked against SHA-256 sums before they are kept. The voice workers load files only from `paroh-model://`, which serves the model folder read-only, with remote models turned off in Transformers.js.

## Updates

**Settings → Updates** is off until the person turns it on. When on, the main process (`src/main/updates.ts`, using `electron-updater`) asks GitHub for `https://github.com/pankqx/Paroh/releases` and the release's `latest-linux.yml` / `latest.yml` at start-up (after 30 s) and every six hours. Those requests carry no account, vault or usage data; GitHub sees the IP address, as with any download. Downloading and installing each wait for a click. The download is checked against the SHA-512 in the release's `.yml` before anything is installed; the `.deb` is then installed with `dpkg -i` through `pkexec`, so Ubuntu asks for the password, and Paroh restarts. The trust root is the GitHub repository: whoever can publish a release there can ship an update, so the account needs two-factor sign-in, and releases are only ever made as drafts by the Release workflow and published by hand. Copies from a store (`$SNAP`, `process.windowsStore`, Flatpak) and development builds never run the updater.

## Spellcheck

On Linux, Chromium downloads Hunspell dictionaries from Google (`redirector.gvt1.com`) the first time it needs one, which would break "nothing leaves the device". Paroh ships `en-GB-10-1.bdic` and `en-US-10-1.bdic` (`assets/dictionaries`, MPL 1.1), copies them into `<userData>/Dictionaries` before Chromium starts, picks American English only on US systems, and sets the dictionary download address to `http://127.0.0.1:9/`, so a request for any other language fails on the computer. Windows and macOS use the system spellchecker, which downloads nothing.

## Clipboard & External Content

Board exports are written by the main process only after checking that the data is really a PNG (signature) or an SVG, and only to the place chosen in the save dialog. The SVG is self-contained (embedded fonts and pictures, no links), and board pictures must be files under the vault's `media/` folder.

Pages read HTML inside Markdown only into the blocks they know (callouts, toggles, columns, maths, tables, databases, page cards and embeds); the editor schema drops everything else, including `<script>` and event attributes. A web embed keeps its link only if it starts with `https://` and opens in the browser, never inside Paroh. Page covers must be files under the vault's `media/` folder. KaTeX renders with `trust: false`, so formulas can't make links or load pictures.

Clipboard is never read programmatically — only written to on explicit user copy actions (the app's pages are granted `clipboard-sanitized-write` and nothing else beyond the microphone and the camera, which a page asks for only when you press record or open the camera, and which go off when you stop or close it). External links open via the OS default browser (`shell.openExternal`), never loaded inside an in-app `BrowserWindow` or iframe. Images pasted/embedded are stored locally in `vault/attachments/`; remote image URLs in pasted content are downloaded and localized on paste, never left as live remote references that would leak the user's IP/activity on every future entry render.

## Logging Discipline

Reiterating `architecture.md`'s hard rule with implementation teeth: the logging utility itself is typed so that anything resembling entry body content cannot be passed to a log call without a type error — this is enforced structurally, not just by reviewer discipline. Crash reporting (if/when added) is configured to strip file contents from any stack trace context before it's ever written or transmitted.

## Dependency Security

`npm audit` (or equivalent) run in CI on every PR touching `package.json`. New dependencies are evaluated against `coding-standards.md`'s "not introduce unnecessary dependencies" rule before being added — every dependency is a security surface, not just a convenience.

## Future: Encryption at Rest

Not built in Phase 1-6. When designed (tracked in `future-ideas.md`), the guiding constraint is that it must be opt-in, per-vault, and use a key the user holds — Paroh's own servers (there are none) can never be a recovery path, since that would contradict the local-first threat model entirely. Losing the key means losing access, and that trade-off must be stated to the user plainly before they opt in.

## What This Document Does Not Cover

Legal/compliance requirements (GDPR-style data subject rights, etc.) if Paroh ever handles any account-bound data (e.g., a future first-party sync service) — that would need its own document at that time, not retrofitted here speculatively.
