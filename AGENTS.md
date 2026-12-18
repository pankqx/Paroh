# AGENTS.md: Paroh — offline-first personal operating system

Instructions for AI coding agents (Claude Code, Codex, Cursor, Copilot and others) working in this repository. People can read it too.

## What this is
An offline-first, privacy-first personal OS with journaling at the centre. Packages for Ubuntu, Windows and Android.

## Stack
React + TypeScript + Vite, Motion, Electron (desktop), Capacitor (Android), Vitest.

## Run it
```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run build:ubuntu
```

## Deploy
Desktop builds through electron-builder; CI in `.github/workflows`. The website in `site/` is published to GitHub Pages by `.github/workflows/pages.yml`.

## Layout
- `.github/`: GitHub Actions (build / deploy)
- `android/`: Android project
- `assets/`: images, fonts and other assets
- `build/`: build helpers
- `docs/`: documentation and notes
- `references/`
- `site/`: the public website on GitHub Pages (plain HTML, CSS and JS, no build step)
- `src/`: application source
- `tests/`: automated tests
- `tools/`: developer tools
- `vault/`

## Project rules
- Offline and private by default: no analytics, no data leaves the device unless the user turns a feature on.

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
- Update the README when setup or behaviour changes.
