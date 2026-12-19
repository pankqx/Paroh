# Installing and testing a new Paroh on Ubuntu

Test the snap: it is what the Snap Store ships. The journal lives in `~/Paroh`, and no install or removal touches it.

## 1. Back up and see what is installed

```bash
cp -a ~/Paroh ~/Paroh-backup-$(date +%F)
snap list paroh 2>/dev/null
dpkg -l paroh 2>/dev/null | tail -1
```

Keep one kind installed at a time.

## 2. Get the code

```bash
git checkout main && git pull
node -v      # 22 or newer
npm ci
```

## 3. Install

**Snap (recommended)**

```bash
npm run build:snap
sudo snap remove paroh                      # only if an older snap is installed
sudo snap install --dangerous ./dist/Paroh-*-amd64.snap
sudo snap connect paroh:audio-record
sudo snap connect paroh:camera
sudo snap connect paroh:removable-media     # only for a vault on a USB disk
snap run paroh
```

`--dangerous` means "not signed by the store"; a local snap never updates itself. If the build asks for snapcraft:
`sudo snap install snapcraft --classic`. The snap keeps its settings apart from the .deb, so it may ask for the
vault again: pick `~/Paroh`. The Today panel from a terminal: `snap run paroh --today`.

**.deb** (updates itself from GitHub Releases once Settings → Updates is on)

```bash
npm run build:ubuntu
sudo apt install ./dist/Paroh-*-amd64.deb
```

**AppImage**: `chmod +x dist/Paroh-*.AppImage && ./dist/Paroh-*.AppImage` (no Chromium sandbox on 24.04+).

**From source**: `npm run dev` (no packaging, top bar launcher or updates).

Remove a test copy with `sudo snap remove paroh` or `sudo apt remove paroh`; `~/Paroh` stays.

## 4. Checklist

### Start and safety
- [ ] Opens on `~/Paroh` with your entries, notes and pages.
- [ ] A line written, Paroh closed and reopened: the line is there.
- [ ] A day's `.md` edited in another editor shows up in Paroh.
- [ ] With Wi-Fi off, everything except update checks works.

### Home and layout
- [ ] Home's moving sky and week ring are smooth and the fan stays quiet.
- [ ] Ctrl+\ (left), Ctrl+Shift+\ (right), Ctrl+J (bottom) on Notes, Pages and Calendar.
- [ ] Ctrl+. focus mode and Leave focus.
- [ ] The floating menu on every screen; Ctrl+Alt+\ hides it.
- [ ] Settings → Appearance: every theme has readable text.

### Journal
- [ ] Timeline, On this day, templates.
- [ ] Speak (snap: after connecting `audio-record`).
- [ ] Make it beautiful with Ollama, and Undo.

### Notes
- [ ] Explorer tree: folders, folders inside folders, drag notes and pages in.
- [ ] Tabs, remembered after a restart.
- [ ] Live, Source and Split.
- [ ] Line numbers and margin line colours.
- [ ] Folder board: columns per folder, drill in, drag to refile.
- [ ] Graph view stays readable with many notes.
- [ ] Notes: the … menu on a note and on a page (and right click) pins and deletes; Trash brings a page back; the trash button on an open page works.
- [ ] Notes and pages open in the same tab row; New offers note, page and folder.
- [ ] Folders view: tiles and list, double click into a folder, path and Backspace back, drag a note onto a folder, new folder and note here.
- [ ] Page style: text size slider, font, lines, dots, grid, A5 and Long, on a note and on a page. Journal Page menu has A5.
- [ ] Flow diagram in a note (shapes button) and a page (`/flow`): edit the text, the drawing follows; reopen the note and it is still there.
- [ ] Board card in a note: New board and a linked board; the card opens the board.
- [ ] Nested tags, dictation, Ctrl+Alt+N quick note.

### Pages, Calendar, Tasks, Habits, Audio logs, Look back, Labs
- [ ] Pages: `/` menu, `[[links]]`, database board, maths, image crop.
- [ ] Calendar on white paper in every theme; the year rail jumps months and years.
- [ ] Tasks and habits save to `Tasks.md` and `Habits.md`.
- [ ] Tasks, subtasks: open a task, add three subtasks with Enter, rename one, Alt+↑ to move one, delete one and press Undo. The card shows "2/3" with a bar; the fold arrow on the card ticks them there. Tick them all: the task stays open and asks "mark the task done?". `Tasks.md` shows them as indented `- [ ]` lines. A repeating task's next copy starts with them unticked.
- [ ] Money, Owed tab: add a take and a give entry, tick one settled, edit, delete; the totals and `Money.md` follow. Switch the currency sign.
- [ ] Money, Spending tab: add a spend with Enter, edit and delete one, move between months, set and clear a budget; `Spending.md` follows.
- [ ] Money, Loans tab: add a loan with a processing fee, check the EMI, press Paid this month's EMI, add a prepayment, open the schedule, delete a payment, close and delete the loan; `Loans.md` follows.
- [ ] Home: Daily English shows two words with examples; Next, Read aloud and the last two weeks work; Settings → Home hides it.
- [ ] Audio logs: record, play, delete, Undo.
- [ ] Look back: Month and Life stories.
- [ ] Settings → Labs shows and hides Boards, Planner and Library.

### Ubuntu top bar
- [ ] Paroh's icon in the top bar.
- [ ] Its menu, and `paroh --today`, open the Today panel on the right.
- [ ] Settings → Ubuntu top bar: connect the calendar (the snap shows a command to run once), log out and in, plans show in the clock menu.

### Updates
- [ ] Snap: Settings → Updates says the Snap Store keeps Paroh up to date.
- [ ] .deb: Check for new versions and Update by itself switch on and off; Check now says there is no published release until one exists.
- [ ] With a newer release published: it downloads by itself and the "ready" card offers Restart now and Later.
