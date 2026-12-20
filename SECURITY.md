# Security policy

Paroh keeps your journal, notes, money and plans on your own computer. If you find a way for someone else to read
that data, change it, or make Paroh do something you did not ask for, please tell me privately first, so it can
be fixed before anyone else learns about it.

## Reporting a problem

- **Preferred:** open a private report on GitHub: the repository's **Security** tab →
  **Report a vulnerability** ([direct link](https://github.com/pankqx/Paroh/security/advisories/new)).
  Only the maintainer can see it.
- Please do **not** open a public issue for a security problem.

Say what you found, the version of Paroh (Settings → About, or `snap info paroh`), how it was installed (Snap
Store, `.deb`, AppImage, Windows) and the steps to see it happen. You will hear back within a week. Once it is
fixed, the release notes will thank you by name if you like.

## Supported versions

Only the newest release gets security fixes. The Snap Store copy updates itself; other copies update from
**Settings → Updates**.

| Version | Fixes |
|---|---|
| 0.1.x (newest) | Yes |
| Older | No, please update |

## What is in scope

- The Paroh desktop app (Ubuntu, Windows) and the Android app built from this repository.
- The release process in `.github/workflows` and the website in `site/`.

Out of scope: someone who already controls your computer or your unlocked account (they can read any file you
can), and problems in Ollama, Electron or Ubuntu themselves (report those to their projects).

## How Paroh is protected

The full details are in [`docs/security.md`](docs/security.md). In short:

- Everything stays on your computer. No account, no analytics, nothing sent anywhere unless you switch a
  feature on, and local AI only ever talks to Ollama on `127.0.0.1`.
- The app's pages are sandboxed with no Node.js access, behind a strict content security policy. They reach
  your files only through a short, explicit list of requests, and the main process answers those only for
  Paroh's own page and only inside your vault folder.
- Installed builds have Electron's "fuses" set so the app can't be used as a Node.js runner or have code
  injected through environment variables or a debugger.
- Releases are built by GitHub Actions from a version tag and uploaded as drafts or to the Snap Store's edge
  channel; publishing is always a manual step.
