# Putting Paroh on the Snap Store

Paroh builds as a strictly confined snap on the `core22` base. The vault stays in the
real `~/Paroh`, not inside the snap's own hidden home folder, so notes survive every
update and removal of the snap.

## 1. Build and try it on your laptop

```bash
npm ci
npm run build:snap                       # makes dist/Paroh-<version>-amd64.snap
sudo snap install --dangerous ./dist/Paroh-*-amd64.snap
sudo snap connect paroh:audio-record     # voice notes and audio logs
sudo snap connect paroh:camera           # only if you use the camera in Paroh
snap run paroh
```

`--dangerous` is only needed because a local build is not signed by the store.
Check these before you upload:

- Your existing notes show up (Paroh opens `~/Paroh`).
- Recording an audio log works after `paroh:audio-record` is connected.
- Inserting an image from `~/Pictures` and from a USB stick works.
- Quick note, the tray and spell check work.

To remove the test copy: `sudo snap remove paroh` (your `~/Paroh` folder is kept).

## 2. Register the name (once)

```bash
sudo snap install snapcraft --classic
snapcraft login                          # your Ubuntu One account
snapcraft register paroh
```

## 3. Upload to a test channel first

```bash
snapcraft upload --release=edge dist/Paroh-*-amd64.snap
```

Install it from the store with `sudo snap remove paroh && sudo snap install paroh --edge`
and test again. When it is good, promote the same revision:
`snapcraft promote paroh --from-channel edge --to-channel stable` (or in the dashboard's
Releases page, through `beta` or `candidate` if friends test first).

### Let the Release workflow upload to edge

```bash
snapcraft export-login --snaps=paroh --channels=edge --expires=2027-12-31 paroh-ci-login.txt
```

Add the file's contents as the repository secret `SNAPCRAFT_STORE_CREDENTIALS` (Settings →
Secrets and variables → Actions), then delete the file. Each version tag then uploads the snap
to `edge`. Promoting to `stable` stays manual.

## 4. Ask for the microphone plug to connect by itself

`audio-record` and `camera` do not connect automatically for new snaps. On
https://forum.snapcraft.io, post in the `store-requests` category asking for
auto-connection of `audio-record` for `paroh`, and say it is for voice notes in a journal
app. Until that is approved, the store page should tell people to run
`sudo snap connect paroh:audio-record`.

## 5. Store listing

The store reads the summary from `electron-builder.yml`. In the dashboard, add the
description, a few screenshots (1280x800 works well), the icon from `build/icon.png`, the
licence (`GPL-3.0-only`), the GitHub link, the website (https://pankqx.github.io/Paroh/) and the privacy policy
(https://pankqx.github.io/Paroh/privacy.html).

## Updates

Snap copies update themselves from the store, so Paroh's own updater stays quiet inside a
snap. To ship an update: bump `version` in `package.json`, build, upload to `edge`, test,
then promote.

## If the snap misbehaves

The `core22` build uses electron-builder's default desktop runtime. If you see missing
fonts, a blank window or broken file dialogs on Ubuntu 24.04 or newer, the fallback is a
`core24` build made with snapcraft and the `gnome` extension. CI installs the snap on a
clean Ubuntu runner and starts it on every change to the build files, so a broken snap
shows up there first.
