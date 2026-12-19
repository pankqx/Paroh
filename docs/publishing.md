# Where Paroh can be published

| Route | Cost | Who updates Paroh | Status |
| --- | --- | --- | --- |
| Snap Store | Free | The store | Ready: `docs/snap-store.md` |
| GitHub Releases: .deb, AppImage, Windows .exe | Free | Paroh itself (Settings → Updates) | Built by `.github/workflows/release.yml` |
| Microsoft Store (MSIX) | Free for individuals | The store | Ready: `docs/microsoft-store.md` |
| winget | Free | A manifest pull request per version | Later; works best with a signed .exe. The Store copy is also in winget's `msstore` source. |
| Microsoft Store (.exe) | Code-signing certificate | Paroh itself | Not chosen |
| Flathub | Free | Flathub | Later: build from source without network, `io.github.pankqx.Paroh`, metainfo; Flathub forbids AI-written manifests and AI-opened submissions, so that submission is written by hand |

Before any listing: replace the placeholder `LICENSE` with a real licence.

## Updates in each kind of install

- Snap, Microsoft Store, Flathub: the store updates Paroh; Settings → Updates says so and does nothing.
- .deb: with **Update by itself** on, a new version downloads in the background and a "ready" card asks for a
  restart; Ubuntu asks for the password once. It is never installed silently on close.
- AppImage and Windows .exe: downloads in the background and installs when Paroh closes, or on **Restart now**.
- Checking stays off until switched on in Settings: nothing leaves the laptop unless the person turns it on.

Shipping a version: `docs/release-plan.md` → Publishing a version.
