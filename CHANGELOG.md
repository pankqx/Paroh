# Changelog

## Unreleased

- **Phone and web app fixes.** Speak now records a voice note into Audio logs
  there (voice typing is desktop-only), and the dictation bar, the editor's
  Speak button, the quick-note card and the neural voice no longer show where
  they can't work. On a phone the Calendar opens on the month, with the day
  sheet only after you tap a day.
- **Keep a copy of a browser journal.** The web app's Settings → Keep a copy
  downloads one .zip of everything kept in the browser; the desktop Import
  opens it. Board pictures download too, instead of vanishing into the
  browser's storage.
- **Voice notes on iPhone.** Recording picks a format the browser supports
  (MP4 on Safari) and plays it back with the right type.
- Labs tools no longer show in the footer while Labs is off, and the web app
  says "Kept in this browser" instead of a phone folder.
- **Local AI is gone; voice stays.** "Make it beautiful", Ask your notes,
  code help, the board AI and every other feature that ran a local model
  (Ollama) are taken out. Dictation (Whisper on this computer) and Read aloud
  stay, and so does the opt-in Editor's Note.
- **Faster.** Rarely used screens load on first visit (and quietly in the
  background a moment after Paroh opens), so the app starts sooner; screens
  change in about 0.15 seconds; long note lists only draw the rows you see.
- **A new opening animation**: dots fly in and form the P, a ring of light,
  then the name, in about 2.5 seconds. Any key or click skips it. Settings →
  Layout → Opening animation: Full, Short or Off.
- **Window buttons on the right**, quiet and round, like Ubuntu. Settings →
  Layout → Window buttons puts them back on the left as Mac lights.
- **Page frames.** Settings → Layout → Page frames → Framed puts the sidebar,
  the top bar, the note list, the page and the side panel each in a closed box
  with rounded corners, like a code editor. Open is the old look.
- **Shortcuts like Obsidian**: Ctrl+O opens a quick switcher for notes, pages
  and journal days; Ctrl+N a new note; Ctrl+W closes the tab; Ctrl+Tab and
  Ctrl+Shift+Tab move between tabs; Ctrl+E switches Live and Source; Ctrl+G
  opens the notes graph. All can be changed in Settings.
- **Journal: mood and tags under the title**, next to the date, instead of a
  bar at the foot of the page. The foot is one quiet line.
- **Fixed: the slash menu and the link menu did not scroll** when the arrow
  keys moved past the last visible item.
- **Fixed: the search box in the note list was squashed** in a big vault.
- The app menu bar (File, Edit, View) no longer shows in the installed app on
  Linux and Windows.
## 0.1.5

- **Keyboard shortcuts you can change.** Settings → Keyboard shortcuts lists
  every shortcut: press Change and then the new keys, Remove one, or Reset one
  or all. A key already in use asks before it moves, and keys that belong to
  typing (copy, paste, undo, bold) are refused. Ctrl+/ opens a cheat sheet of
  them all. New shortcuts: Ctrl+1 to Ctrl+9 open Home, Today, Journal, Notes,
  Calendar, Tasks, Habits, Money and Look back, and Ctrl+, opens Settings.
- **Fixed: the tabs above a note were huge** when a page was open beside a
  note: the page's tab took the size of a whole screen, the names floated in
  the middle and the open tab was pushed to the far right. Tabs are slim again,
  start on the left, scroll with the mouse wheel and keep the open one in view.
- **Fixed: the Journal timeline sat inside a box**, borrowed from the life
  timeline in Horizons (which in turn got the journal's width).
- **Fixed: a long note title was cut to one line** with tiny scroll arrows; it
  now wraps.
- **Fixed:** the day chips in a custom habit picked up an older style, and the
  board library's shape grid was laid out as columns of text.

## 0.1.4

- **Security.** Only Paroh's own page can now ask the app to read or write
  your vault, use the microphone or the camera; a request from anything else is
  refused. An installed Paroh can no longer be started as a plain Node.js
  program, have code slipped in through `NODE_OPTIONS` or a debugger flag, or
  be pointed at another website with an environment variable. The page's
  content security rules are stricter, and importing a damaged or crafted
  archive can no longer fill the memory. KaTeX (maths) is updated to fix a
  known weakness.
- **Releases.** The Snap Store login is only ever seen by the one step that
  uploads, never by the build, and every workflow runs with read-only access
  unless it writes the release. Dependabot now proposes security updates.

## 0.1.3

- **Fixed: Paroh did nothing when opened from the app grid or the App Center** while
  it was still running in the background (from the top bar icon or the Today
  panel). Every launch now brings the window to the front, or opens it if it
  was closed.

## 0.1.2

- **Home** no longer has the floating sticky notes, and their switch is gone
  from Settings → Home.
- **Licence:** Paroh is now free software under the GNU GPL, version 3 only.

## 0.1.1

- **Fixed: deleting in Money closed the app.** Every "Are you sure?" question
  is now drawn inside Paroh instead of a native box, which could take the whole
  app down in the snap. A screen that fails now shows a calm card with Reload,
  and a crashed window reloads itself.
- **Window buttons.** Paroh draws its own close, minimise and maximise lights
  (red, yellow, green) on Ubuntu and Windows. Drag the window by the top bar or
  the sidebar's head.
- **Money** has three tabs: **Spending** (what you spent, on what, by month and
  category, with an optional monthly budget), **Owed** (take and give, as
  before) and **Loans** (borrowed, charges, money received, interest flat or
  reducing, EMI, schedule, payments, balance and next due date). Kept in
  `Spending.md` and `Loans.md`.
- **Subtasks** inside a task, with a 2/5 count on the card.
- **Home** has floating sticky notes (Settings → Home can turn them off).
- **Settings → About** has a Made by card with links.

## 0.1.0

- **One Notes place.** Notes and pages share one row of tabs and one **New**
  button (note, page or folder). Every row in the list has a **…** menu (and
  right click) to open, pin or delete; pages go to the **Trash** at the bottom
  of the list and can come back. An open page has its own trash button.
- **Folders view** in Notes: one folder at a time as big tiles or a list, with
  the path at the top, sorting, search inside the folder, new folders and
  notes, and drag and drop to move.
- **Page style** for notes and pages: text size from 12 to 32, font, paper
  (plain, lines, dots, grid) and A5 or long sheets. The journal gets **A5** and
  a wider size range too.
- **Flow diagrams** from a few lines of text, in notes (shapes button) and
  pages (`/flow`), drawn offline. **Board cards** in notes and `/board` in
  pages, new or linked.
- **Money**, a new tool under Plan: money to take and to give, with totals and
  the net at the top, a quick add row, open and settled lists, a filter by
  person, and edit and delete. Kept in `<vault>/Money.md` as a readable
  checklist. The currency sign (₹ by default, or $, € or £) is a choice on
  this device. The demo adds two entries.
- **Daily English** on Home: an everyday word and a Gen Z word each day, with
  meanings and two examples, from a built-in offline list. Next, Read aloud,
  and the last two weeks' words. **Settings → Home** can hide it.

- Paroh can update itself. With **Settings → Updates → Check for new versions**
  on, **Update by itself** downloads a new version in the background and shows a
  small "ready" card with Restart now and Later. The AppImage and Windows builds
  also install it when Paroh closes; the .deb installs on restart, after Ubuntu's
  password prompt. Store copies are still updated by their store.
- Microsoft Store package: `npm run build:msstore` builds the MSIX (.appx), and
  the Release workflow builds it with the Partner Center identity once that is
  saved as repository variables. The Release workflow also uploads the snap to
  the Snap Store's edge channel once its credentials secret exists.
- New guides: `docs/install-and-test.md`, `docs/publishing.md`,
  `docs/microsoft-store.md`.

- Photos, the camera and videos everywhere you write. Pages, Notepad notes,
  journal days and Boards can take photos and videos from the computer, a
  photo or video from the camera (Boards: photos), or a paste or drop. Each
  item keeps its files in its own folder (`media/pages/<id>/`,
  `media/notes/<id>/`, `media/journal/<date>/`, `media/boards/<id>/`), and
  deleting a page, note or board for good removes that folder unless
  something left still shows its files. In the Notepad a photo is a line
  of its own with a caption; the AI tools work on the words and keep it.

- A gear in the top bar shows the settings for the room you are in: the
  AI switches that room uses, with their downloads, the daily reminder in
  Today and the Journal, and the theme and type style everywhere. The
  colour and type pickers moved out of the top bar (they are in the gear
  and in Settings → Appearance), and a **Notepad** button took their place.
  Rooms no longer switch AI features on or download models themselves:
  "Set up dictation", "Set up the voice" and the other "Turn on" buttons
  open the gear at the right switch.

- Dictation keeps listening while you work on the note. Clicking, typing and
  Enter behave as usual; each phrase you say is written at the cursor (or in
  the title, if the cursor is there) as one step Ctrl+Z can undo. A small dot
  in the margin shows the line the words will land on. Only Esc stops; Space
  and the symbol keys type normally again.

- Faster. Paroh opens in about half the time (a shorter opening screen),
  rooms appear without the long rise, and the lists behind the Notepad and
  Pages are kept in memory: only notes and pages that changed on disk are
  read again. With 600 notes and 300 pages, opening Pages went from about
  400 ms of reading to under 50 ms.

- Fixed: pressing Enter in the title joined what you typed next onto the
  start of the note's first line. Enter now starts a fresh first line.

- Fixed: Paroh's icon was missing from the Ubuntu dock and app grid. The
  package installs 16–512 px icons, and the window sets its own icon.

- In-app updates. Settings → Updates → "Check for new versions" (off until
  you turn it on) asks GitHub Releases for a newer Paroh when it starts and
  every six hours. The top bar says when one is out; Download and Install
  and restart each wait for a click. On Ubuntu the `.deb` installs through
  the system password prompt; copies from the Snap Store or Microsoft Store
  are left to the store. A Release workflow turns a `v*` tag into a draft
  release with the Ubuntu and Windows installers.

- Fixed: "Get the voice" stopped with "misaki/us_gold.json arrived
  incomplete". GitHub sends the word lists compressed, and the size check
  compared the unpacked file with the compressed size. Compressed downloads
  are now checked by their SHA-256 only.

- Spellcheck no longer contacts Google. On Linux, Chromium used to download
  its spelling dictionary from Google the first time you typed. Paroh now
  ships British and American English (about 450 KB each, MPL 1.1),
  installs them at start-up, and sends any other dictionary request to a
  local address where nothing listens.

- Paroh 2, part 5 (local AI). Everything runs with Ollama on this laptop,
  each feature behind its own switch. **Ask Paroh** answers questions from
  your journal, notes and pages with numbered sources, and summarises the
  week (Ask AI in the dock, the Local AI chip, Ctrl K). **Library** on the
  Make side shows everything in one place, with search by meaning.
  **Code help** in Pages code blocks: Explain, Fix with a preview, and
  next-line suggestions on Ctrl Space. **AI mind map** on Boards turns an
  idea into branches. **Read aloud** gets a soft neural voice (Kokoro,
  downloaded once, about 100 MB) with four voices, speed and warmth, next
  to the system voice. Settings picks the model for each job; the
  Notepad's model choice moves there. Fixed: a page made with Ctrl K while
  Pages was open showed "This page is no longer here." The Ubuntu package
  no longer carries the phone build when both were built.

- Paroh 2, part 4 (Boards). Boards get the prototype's layout: tools along
  the top, a library of elements, templates, text styles and uploads on
  the left, and a floating bar under the selection. New: eight shapes,
  connectors that stay stuck to what they join (straight, curved or
  elbow, with labels), mind maps that grow with Tab, frames, tables,
  charts (including notes made each day), a timer, comments, dot votes,
  stickers, align and space evenly, lock, group, a minimap, B&W and Night
  paper, Present (frames become slides) and Export to PNG or SVG with the
  fonts and pictures inside. Older boards open unchanged.

- Paroh 2, part 3 (Pages). A Notion-style space on the Make side: nested
  pages in a tree you drag to reorder, favourites, tabs and split view, and
  a Trash. Type `/` for headings, lists, to-dos, toggles, callouts, quotes,
  code, tables, columns, maths (KaTeX, offline), images, sub-pages, page
  links and web links. Databases with Board, Table, Calendar and Gallery
  views, filters, sorts and your own properties, which can sit inside any
  page. `[[links]]` with backlinks from pages, notes and the journal, a
  small link graph, an outline, page properties, covers, templates and a
  version history with Restore. Pages are Markdown in `pages/`, databases
  are JSON in `databases/`. Ctrl K gets a New page command and Home a
  Pages tile.

- Paroh 2, part 2 (Notepad). The Noting AI notebook is now part of Paroh, on
  the Make side. You type on a typewriter-style page with lists, checkboxes,
  headings and quotes, and it saves as you type, with its own undo. Live
  dictation runs on-device with Whisper. Phrases are written in the order
  you said them, a symbol dock places punctuation and structure right after
  your last words, and spoken commands work too. Local AI tools run through
  Ollama: clean up, summarise, checklist, tone, action items (which can go
  to Tasks), and title and tags. Each is a preview first, marked ✦ once
  kept, and can be undone. Read aloud uses the system voices. Ctrl Alt N
  (or `paroh --quick-note`) opens a floating quick note. The original
  dictation and earlier versions are always kept, and notes are plain
  Markdown in `notes/`.

- Paroh 2, part 1 (look and shell). A new P-Dot logo and app icons, and an
  opening where a grid of dots glitches into the logo. Two sides, Mind and
  Make, with a slim tinted rail, a Mind / Make switch, Ctrl K to reach
  anything, and a dock that only starts new things. Six colour themes
  (Forest by default, Sage, Ocean, Dusk, Filament, Pixels) and three type
  styles (Calm, Modern, Warm); Ivory and Midnight are retired and saved
  choices move over. Home gets a calm hero with "your writing in orbit",
  small tinted tiles you can hide, and a footer. No more glass or blur
  anywhere. The .deb now installs on Ubuntu 22.04, 24.04 and 26.04, and CI
  checks all three.

- Phase 9 mobile: an Android app built with Capacitor from the same code,
  keeping the same Markdown vault in Documents/Paroh so a sync app can carry
  it to your computer. The app now fits phone screens, with a menu drawer
  and larger touch targets. A GitHub workflow builds the APK.

- Phase 8 AI features, all off by default: an Editor's Note for each month in
  Chapters, written by Claude with your own Anthropic API key and saved only if
  you keep it, and on-device transcription of audio logs that makes them
  searchable. Each has its own switch in Settings.

- Phase 7 Windows build: a Windows installer from CI, the test suite running
  on Windows, and Windows fixes (notifications, file watching, one window at
  a time, hidden menu bar).

- Phase 6 polish and packaging: Settings (vault, export and import as .zip,
  daily reminder, AI switches, privacy and support), first-launch onboarding,
  and Ubuntu .deb and .AppImage builds.

- Phase 5 reflection: Chapters (a monthly view with a mood landscape, stats
  and most-used words) and Horizons (life stories on a year or quarter
  timeline, with a list view). The sidebar is now grouped into Today and
  Reflect.

- Phase 4 healing prompts: a 24-week, 120-prompt CBT programme with a daily
  prompt card on the Canvas, skip without reroll, a prompt library you can pick
  from, and prompt history.

- Phase 3 daily practice: habits with streaks and heatmap, to-dos with
  repeats and the "did you finish this?" nudge, audio logs that save as you
  record, and a 30-day mood chart.

- Phase 2 core loop: full-text search with filters, Calendar and All Entries
  pages, wikilinks with backlinks, slash menu, and live pickup of files edited
  outside the app.

- Phase 1 skeleton: Electron + React + TypeScript app, Markdown vault with atomic
  saves, Canvas dashboard (opener, mood check-in, calendar, recent entries) and
  Editor (Tiptap, autosave, mood, tags), tests and an axe-core accessibility pass.

- Full documentation set written: vision, architecture, design system, folder
  structure, feature specifications, UI rules, coding standards, roadmap, tasks,
  accessibility, testing, release plan, security, performance, API contract,
  contribution guide, decisions log, future ideas.
- Initial opener quote/affirmation bank (50 entries) added.
- Project renamed from "Inklight" to "Paroh."
