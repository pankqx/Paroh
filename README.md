# Paroh

[![Get it from the Snap Store](https://snapcraft.io/static/images/badges/en/snap-store-black.svg)](https://snapcraft.io/paroh)

**Your life in one calm app: journal, notes, plans, habits and money, offline.**

Paroh is a free, open-source personal operating system with journaling at its heart. Every day is a plain Markdown file in a folder you own. There is no account and no cloud, nothing leaves your computer unless you switch a feature on, and the AI features run on your own machine with Ollama.

**Website:** [pankqx.github.io/Paroh](https://pankqx.github.io/Paroh/) · **Snap Store:** [snapcraft.io/paroh](https://snapcraft.io/paroh) · **Privacy:** [privacy page](https://pankqx.github.io/Paroh/privacy.html) · **Security:** [SECURITY.md](SECURITY.md)

![Paroh's Home: today's date, a place to write, this week's journal ring, tasks and habits](docs/screenshots/home.webp)

**Home** opens on a page to write on, under a sky that is different every time you open Paroh and warms as you write. Whatever you type there is added to the end of today's entry and saved on its own. Under it, a sliding reel of cards opens every other part of Paroh: use the arrows, the dots, the arrow keys or a swipe.

## Install

On Ubuntu (and any Linux with snaps):

```bash
sudo snap install paroh
sudo snap connect paroh:audio-record   # lets voice notes, audio logs and dictation use the microphone
sudo snap connect paroh:camera         # lets you take photos and videos into a note
```

The Snap Store keeps it up to date. Your vault is the folder `~/Paroh`, so your writing stays even if you remove the snap. Windows builds are on the way; until then you can build them yourself (below). The Android app and the web app are ready to try:

- Android: [Paroh-android.apk](https://github.com/pankqx/Paroh/releases/download/apps-latest/Paroh-android.apk)
- Web (also on iPhone, from Safari): [pankqx.github.io/Paroh/app](https://pankqx.github.io/Paroh/app/), with your journal kept in that browser

These links always point at the newest build from `main` (`docs/mobile.md`).

## What it does

| | |
|---|---|
| **Journal**: a timeline of your days, on this day, templates, speak instead of type, and "make it beautiful" with local AI | **Notes**: quick notes and long pages in one list, folders and nested tags, `[[links]]`, a graph, live or split Markdown, flow diagrams and maths |
| ![Journal timeline](docs/screenshots/journal.webp) | ![Notes with folders and a page open](docs/screenshots/notes.webp) |
| **Calendar**: months that keep scrolling, agenda and year views, a day panel with plans, tasks and habits | **Tasks**: today, upcoming and someday, repeats, priorities and subtasks |
| ![Calendar](docs/screenshots/calendar.webp) | ![Tasks](docs/screenshots/tasks.webp) |
| **Money**: spending by month and category, money owed to and by you, and loans with EMIs and the real interest rate | Also: habits, audio logs, look back, daily English words, nine colour themes, a quick note (Ctrl Alt N) and a Today panel in the Ubuntu top bar |
| ![Money](docs/screenshots/money.webp) | |

All of it is plain files: days in `YYYY-MM/YYYY-MM-DD.md`, tasks in `Tasks.md`, money in `Spending.md`, `Money.md` and `Loans.md`. Open them in any editor, back them up however you like.

## Current status

Paroh is live on the Snap Store's stable channel. All nine roadmap phases are implemented, including Ubuntu and Windows packages, an Android app (see `docs/mobile.md`) and opt-in AI features, each off until you switch it on: a Claude-written Editor's Note in Chapters with your own API key, on-device transcription, and local AI with Ollama (Notepad tools, Ask Paroh, search by meaning, code help, AI mind maps and a neural read-aloud voice). Entries are saved as plain Markdown files with YAML frontmatter in a folder you own, through the atomic save pipeline in `docs/architecture.md`. See `docs/tasks.md` for what is done and what comes next.

## Build from source

Requires Node.js 22 or newer.

```bash
npm install
npm run dev            # start the app with hot reload
npm run build:ubuntu   # build dist/*.deb and dist/*.AppImage
npm run build:snap     # build dist/Paroh-*-amd64.snap for the Snap Store
npm run build:windows  # on Windows: build dist/Paroh-Setup-*.exe
npm run build:msstore  # on Windows: build dist/Paroh-*.appx for the Microsoft Store
npm run dev:mobile     # the phone app in a browser, at phone size
npm run build:android  # with the Android SDK: build the debug APK
```

Install the `.deb` with `sudo apt install ./dist/Paroh-*.deb`, or make the `.AppImage` executable and run it.

**Snap.** `sudo snap install --dangerous ./dist/Paroh-*-amd64.snap` installs a local build, and `sudo snap connect paroh:audio-record` lets it record. The snap keeps your vault in the real `~/Paroh`, so notes outlive the snap. Testing, registering and uploading to the Snap Store are in `docs/snap-store.md`.

### Ubuntu 22.04, 24.04 and 26.04

One `.deb` installs on all three LTS releases. It is built on Ubuntu 22.04 (so it never needs a newer system library), and its dependencies list both the 24.04 `t64` package names and the 22.04 ones. On 24.04 and newer the `.deb` also installs an AppArmor profile so Chromium's sandbox keeps working. The `Build Ubuntu` workflow installs the `.deb` on 22.04, 24.04 and 26.04 and checks that Paroh starts.

The `.AppImage` cannot install an AppArmor profile, so on 24.04 and newer it starts without Chromium's process sandbox (context isolation stays on). Prefer the `.deb` there.

**Updates.** Turn on **Settings → Updates → Check for new versions** and Paroh asks this repository's GitHub Releases for a newer version when it starts and every six hours. Nothing about you or your notes is sent. **Update by itself** (on once checking is on) downloads a new version in the background, checks it against its SHA-512 and shows a small "ready" card with **Restart now** and **Later**: the AppImage and the Windows build also install it when Paroh closes, and the `.deb` installs on restart through Ubuntu's password prompt. Switch it off and each step waits for a click. Copies from the Snap Store or the Microsoft Store are updated by the store instead. Installing and testing a build is in `docs/install-and-test.md`; the stores in `docs/publishing.md`, `docs/snap-store.md` and `docs/microsoft-store.md`; making a release in `docs/release-plan.md`.

Spellcheck works offline. Paroh ships British and American English dictionaries (American on US systems, British everywhere else) and puts them where Chromium looks, so Chromium never downloads a dictionary from Google. See `assets/dictionaries/README.md` for where they come from and their licence.

## Look and feel

Paroh is laid out like a calm desktop app. A labelled sidebar on the left has three groups: **Write** (Today, Journal, Notes, Boards), **Plan** (Calendar, Tasks, Habits, Money) and **Remember** (Audio logs, Look back, Library), with **Search** (Ctrl K) and **Speak** at the top. The fold button shrinks it to icons. If you prefer the floating menu from earlier versions, **Settings → Layout** switches to it: a menu at the bottom of the window with every room, Speak, Search and Settings, which steps out of the way while you type. Press **Ctrl K** anywhere to jump to a tool, start something, search your journal or change the look.

**Like a desktop app.** Alt+Left and Alt+Right (or the back and forward buttons on a mouse) go back and forward between the places you visited. Right-click any text for spelling suggestions, cut, copy, paste, **Paste as plain text** and select all. On a laptop or desktop screen the top bar, dock and buttons are compact; on a touch screen they stay finger-sized.

**Calendar.** The calendar always sits on white paper, whatever theme the rest of Paroh uses. Month shows the months one under another and keeps going as you scroll, each with its own quiet colour; Agenda lists each day's plans and tasks as lines; Year shows the whole year with its goals. Click a day to open its panel: write in that day's journal, add a plan, add or tick a task, and tick today's habits. **Show** picks what appears on the days (plans, tasks, journal, habits), from everything down to dates only.

**Labs.** Boards and the Library are still settling in, so they sit behind **Settings → Labs**, which is off at first. Switch it on and they appear in the sidebar, the dock, Ctrl K and Home.

**Demo.** A new, empty vault starts with a small demo: a welcome page with a weekly-review template, a note in a folder, three tasks, a habit, a board, two money entries, three spends and a loan, so you can see what each part does. **Settings → Demo → Show the demo** switches it off, which takes away only what the demo added (a demo note you edited is kept), or on again in any vault. What the demo added is listed in `<vault>/.paroh/demo.json`.

**Top bar.** Where you are (for example *Write / Journal*), search when the floating menu is on, and a gear. The gear shows the settings for the room you are in: in Today and the Journal, voice typing, Writing AI and the daily reminder; in Notes, dictation, read aloud and its AI tools (with their downloads), and on a page, code help and Ask Paroh; in Boards, AI mind maps. Every room's gear also has the look of the app and a way to **All settings**. AI features are switched on and their models downloaded only there or in Settings; a room that needs one says so and opens its gear.

There are nine colour themes: **Paper**, the default (warm off-white, easy on the eyes), **Snow** (clean white) and **Night** (soft dark), plus Forest, Sage, Ocean, Dusk, Filament and Pixels. There are four type styles: **Book**, the default (Newsreader for writing, Inter for the app), plus Calm, Modern and Warm. Both are in **Settings → Appearance** and under **Look** in any room's gear. Surfaces are always solid: no glass, no blur. The first time this version opens, it switches to Paper and Book once; pick any other look afterwards and it stays.

## Journal

A journal day is a wide page made for writing. **Page** in the top right of the entry sets, on this computer: the width (Column, Wide or Full), the paper (plain, lined, dots or grid), the writing font (Serif, Sans, Mono or Hand), the size and line spacing, **Focus** (everything but the paragraph you are in fades back) and **Typewriter** (the line you are writing stays in the middle of the window).

- **Timeline.** The Journal opens on your story: every entry, newest first, month by month, each with its date, mood, title, first lines, tags and cover. **On this day** at the top shows what you wrote on this date in earlier years. Year chips jump to one year, and **Show earlier** loads older months. **Calendar** and **All entries** sit beside it.
- **Templates.** A blank entry offers a few starts: Gratitude, Morning pages, Evening review, A day out and How I feel. Each one fills in a few headings to get you going, and **Free write** hides them. They go away once you start typing.
- **Speak.** The first button on the toolbar, or **Speak** in the sidebar, writes what you say into today's entry where the cursor is, phrase by phrase, on this computer. Say "new paragraph" or "new line" to start one. It uses the same speech model as the Notepad, which downloads once from the journal's gear.
- **Make it beautiful.** With **Writing AI** on, the sparkle button sends the entry (or just the part you selected) to Ollama on this computer and rewrites it so it reads well, in one of five styles: Story, Clear, Warm, Poetic or Light touch. It keeps the first person and every fact, person and feeling, and adds nothing new. Photos, videos and code stay exactly where they were. You see the result in place, then **Keep**, **Undo** or try another style. **Quick tidy** in the same menu fixes capitals and spacing without AI.

Your vault defaults to `~/Paroh`. On first launch Paroh asks where to keep it; change it later in **Settings**, or set `PAROH_VAULT=/path/to/folder` when starting the app.

Each day is one file: `<vault>/YYYY-MM/YYYY-MM-DD.md`. You can open, edit or back up these files with any editor.

**Tasks and habits** are plain Markdown too: `<vault>/Tasks.md` (one task per line, `- [ ]` or `- [x]`, with its due date, priority and repeat; a task's subtasks are the indented checklist lines under it, like `    - [ ] Pack books`) and `<vault>/Habits.md`. You can tick, add or edit them in any editor and Paroh picks the change up. A vault from an older Paroh is moved over once, and the old JSON is kept beside it as `*.json.migrated`.

**Money** has three tabs, and the one you were on is remembered. A strip on top shows what you spent this month, the net you are owed and your EMIs a month.

- **Spending**: write what you spent (amount, what on, a note, the date and, if you like, how you paid: Cash, UPI, Card, Bank or Other). Press Enter to save. Pick a month with the arrows to see its total against the month before, where the money went (a bar per category) and the spends by day, each day with its total. Set a monthly budget to see what is left or how far over you are. Everything is in `<vault>/Spending.md`, one line per spend, like `- 2026-12-19 250 Food: Lunch with Ravi 💳 UPI`, and the budget sits at the top of that file.
- **Owed**: money to take (someone owes you) and money to give (you owe someone). The top shows what is open to take, to give and the net; the add row takes Take or Give, the person, the amount, a note, the date and an optional due date. Open entries come first, soonest due on top; tick one when it is settled and it moves to **Settled**. **Show** filters by person, and each entry can be edited or deleted. Everything is in `<vault>/Money.md`, one line per entry, like `- [ ] take 250 from Ravi: Lunch ➕ 2026-12-19 📅 2026-12-26`.
- **Loans**: add a loan with the amount borrowed, the charges taken out (processing fee, transaction charges and so on), the yearly interest rate, reducing or flat interest, the months, the day you took it and the first EMI date. Paroh works out the EMI (or uses the bank's figure if you type it), what reached your account, the total interest, the total you will pay, the cost of the loan with charges, and the real yearly rate after charges. Record payments with **Paid this month's EMI** or **Add a payment**; paying more than the EMI is a prepayment and shortens the loan. Each loan shows what is paid, what is left, EMIs left, the next due date (with a warning when overdue) and a month-by-month schedule. A finished loan can be closed. Everything is in `<vault>/Loans.md`, a section per loan with its payments under it.

The currency sign (₹, $, € or £) is picked at the top and kept on this computer; amounts never change when you switch it. All three files are plain Markdown, so you can edit them in any editor too.

**Daily English** on Home shows one everyday English word and one Gen Z word each day, each with its meaning and two example sentences. The words come from a list built into Paroh, so it works offline; they stay the same all day, change at midnight, and none comes back until the whole list has been shown. **Next** peeks at another word without changing today's, **Read aloud** says it, and **Seen in the last two weeks** lists the earlier words. **Settings → Home** hides the card.

**Habits** are one quiet row each: tick today, see the streak and two weeks of dots. **Details** opens the best run, the last 30 days and half a year of squares, with Edit and Archive. **New habit** sits at the top; archived habits fold away at the bottom.

**Audio logs** are grouped by day (Today, Yesterday, then dates), with one **Record** button at the top. They can be deleted from their list. **Undo** brings one back; until then the recording waits in `<vault>/.paroh/trash/audio/`.

**Look back** is one place with a **Month / Life stories** switch at the top. Month is the chapter for a month you lived (moods, stats, week by week, its entries); Life stories is the Horizons timeline of the longer stories in your life.

**Photos and videos** go wherever you are writing: Pages (**Photo or video** and **Camera** above the page, `/camera`, or drop them in), the Notepad, a journal day (the toolbar's photo, video and camera buttons) and Boards (pictures and the camera). Each one's files are kept in a folder of its own: `<vault>/media/pages/<id>/`, `media/notes/<id>/`, `media/journal/<date>/` and `media/boards/<id>/`. Deleting a page, note or board for good removes its folder too, unless something left still shows those files. The camera is only switched on while its window is open, and nothing is kept until you press **Use photo** or **Use video**.

## Notes

Notes holds two kinds of writing in one list: **quick notes**, typed or spoken, and **pages** for longer documents. **New** asks which one you want. The list on the left has:

- **Search** through notes and pages at once.
- **Folders** for notes, as before: a tree with counts, drag a note onto a folder to file it.
- **Tags**, nested like Bear: a tag with a slash, such as `#uni/semester 3`, sits under `#uni`, and picking `#uni` shows every note tagged with it or a tag under it.
- **All, Pinned, Voice, Pages and Archived**, to narrow the list. Starred pages show with pinned notes.

A page opens beside the same list, in the same row of tabs as your notes, so switching between a note and a page is one click. The page tree, databases and templates are one click away, from the button at the left of the bar under the tabs. Pages keep their own nesting: a page can sit inside another page.

- **Delete.** Every note and page in the list has a **…** menu (or right click): **Open**, **Pin**, and **Delete note** (asked once more, then gone for good) or **Move page to the trash**. An open page has a trash button beside its folder. **Trash** at the bottom of the list brings pages back.
- **Folders view.** **Folders** at the top of the list (or the folder button above a note) shows one folder at a time as big tiles, like a file manager: double click a folder to go in, use the path at the top (or Backspace) to come back, and drag a note or page onto a folder tile, or onto a part of the path, to move it. Sort by A–Z or Recent, search inside the folder, switch between tiles and a list, and make a folder or a note right there. **Board** and **Graph** are the other two ways to see everything.
- **Page style** (the sliders button above a note) sets the **text size** (12 to 32, with A− and A+), the **font**, the **paper** (plain, lines, dots or a grid) and the **sheet**: **Long**, one page that grows, or **A5**, sheets of A5 paper with a fold line at each page. It is one setting for notes and pages, kept on this computer. The journal's **Page** menu has **A5** too.
- **Flow diagrams and boards.** The shapes button above a note inserts a **flow diagram** drawn from a few lines (`Idea -> Plan -> Build`, `{Ready?} -yes-> (Ship)`, `[Box]`, `(Round)`, `{Question?}`, and a first line of `right` to draw it sideways), or a **board** card, new or linked, that opens the board. In a page, type `/flow` or `/board`. Diagrams are drawn on this computer; in the file they are a ```` ```flow ```` block, and a board card is a `[Board: …](paroh:board/…)` link.

### Quick notes

Quick notes merge in the earlier Noting AI app.

- **Type** in a plain, typewriter-style page. `1. `, `- `, `[] `, `# ` and `> ` start lists, checkboxes, headings and quotes; Enter continues a list; Ctrl Z and Ctrl Shift Z undo and redo. Notes save as you type.
- **Talk.** Press the mic and speak. Whisper turns what you say into text on this computer, phrase by phrase, so nothing you say leaves the laptop. The speech model (about 80 MB) downloads once, from the Notepad's gear or **Settings → AI features**. While it listens, the note stays yours: click anywhere, type, press Enter, and the next thing you say is written where the cursor is (in the title too, if that is where you clicked). Each phrase is one step Ctrl+Z can undo. Tap the symbol dock (`.` `,` `?` `!` `↵` `¶` `1.` `•` `☐` `H` `“` `⌫`) and the symbol lands right after the words you have said, or say “comma”, “new line”, “numbered list”, “checkbox”, “next” or “new heading”. Esc stops. When you are not dictating, the same dock formats the line you are on.
- **AI tools, on this computer.** Turn on **Writing AI with Ollama** and the tools appear: Clean up dictation, Summarise, Make a checklist, Rewrite tone, Action items, and Title and tags. Each answer is a preview you keep or discard. Kept text is marked ✦, and Undo brings the note back. Action items can go straight to Tasks. Paroh only talks to Ollama on `127.0.0.1`. Install Ollama from [ollama.com](https://ollama.com/download), then run `ollama pull qwen3.5:4b`. Paroh uses `qwen3.5:4b` when it is installed; pick another in the Notepad or under **Settings → AI features → Models on this laptop**.
- **Read aloud** in a soft neural voice made on this laptop, or with the system's voices. Choose **Neural · soft** in the Read aloud card and press **Set up the voice**, which opens the switch in the gear: Kokoro (about 100 MB) downloads once and then works offline, with four voices, speed and warmth. The words-to-sounds rules are a TypeScript port of misaki's dictionaries, so nothing GPL ships with Paroh. The **System** voice needs `sudo apt install speech-dispatcher espeak-ng` on Ubuntu.
- **Folders**, like vaults in Obsidian. **New folder** in the side list makes one, and the + beside a folder makes one inside it. Drag a note onto a folder, or pick it from the **Folder** box above the note. Each folder has Rename and Remove buttons; removing one moves its notes up a level, so nothing is lost. A note's folder is the `folder:` line in its frontmatter, so the files stay in `notes/` and other editors still find them.
- **Line numbers.** The **Line numbers** button above the note numbers each line. It remembers your choice.
- **Quick note: Ctrl Alt N** opens a small floating note from anywhere, and it saves into the Notepad. If your desktop keeps that key for itself (some Wayland sessions do), add it yourself: **Settings → Keyboard → Custom Shortcuts**, with the command `paroh --quick-note`. That command also works when Paroh is not open.
- **Photos and videos.** The picture button adds photos or videos from your computer, the camera button takes a photo or records a video, and you can paste or drop them on the note too. Each sits on a line of its own with a caption under it; the × in its corner removes it (Ctrl Z brings it back). The AI tools work on your words and leave the photos where they are.
- Your exact words are always kept. **Original and earlier versions**, under each note, shows what you said and every version an AI tool or a restore replaced, with a Restore button for each.

Each note is `<vault>/notes/<id>.md`, plain Markdown that opens in any editor. Lines the AI wrote start with `✦ `. A photo is the line `![caption](media/notes/<id>/photo.jpg)`. The original dictation and earlier versions live beside it in `<vault>/.paroh/notes/<id>.json`.

### Pages

Pages are for documents that grow: plans, class notes, wikis and small databases, in a nested tree you can drag to reorder.

- **Type `/`** for any block: headings, to-do, bullet and numbered lists, toggle, callout, quote, divider, code, table, database, maths, 2 or 3 columns, image, a sub-page, a link to another page, or a web link. Names can have spaces (`/2 col`, `/math block`).
- **Link pages** with `[[Page name]]`. A link to a page that does not exist yet makes it. Each page shows its **backlinks** (from pages, notes and your journal), a small **graph** of what it links to and what links to it, and an outline.
- **Databases** are tables of records with Status, Due, Priority and Tags to start, and any properties you add (text, number, select, multi-select, date, checkbox, link). Each has **Board** (drag cards between columns), **Table**, **Calendar** (drag to a day) and **Gallery** views, with filter, sort and hidden properties per view. A database can sit inside any page and open on its own; the same database shown in two places stays in step.
- **Maths** with KaTeX, offline: type `$x^2$` inline, or add a maths block. Click a formula to edit its LaTeX.
- **Tabs and split view.** Ctrl-click (or the row menu) opens a page in a new tab; **Split view** shows two pages side by side.
- **Pictures** can be cropped or turned (**Crop or turn** in the picture's bar, then drag the box or its handles), sized Small, Text width, Wide or Full width, and a tall picture no longer fills the screen, so you can scroll past it.
- **Folders.** Pages go in the same folders as quick notes: drag a page onto a folder, or pick one from the folder menu at the end of the page tabs. A new page goes into the folder you have open. Renaming or removing a folder takes its pages along, and nothing is deleted.
- **Sub-pages.** `/page` (or **New page** in the `[[` menu) makes a page inside this one and opens it with its title ready to type.
- **Templates**: Project, Meeting notes, Class notes, Reading list and Weekly review, plus any page you save as a template.
- **Covers, favourites, properties and history.** Each page has a tinted cover (or a picture), optional properties, and earlier versions kept about every ten minutes while you write, each with Restore. Pages go to a **Trash** first and can come back.

Each page is `<vault>/pages/<id>.md`, plain Markdown with frontmatter (title, parent, order, tint, properties). Rich blocks use forms other apps read: callouts are `> [!tip]`, toggles are `<details>`, maths is `$…$` and `$$…$$`, tables are GitHub tables, and columns are `<div data-columns>` with Markdown inside. A database in a page is one line, `<div data-database="db-…"></div>`, and its rows live in `<vault>/databases/<id>.json`. Earlier versions of a page are kept in `<vault>/.paroh/pages/<id>.json`.

## Boards

Boards (Make side) are endless paper for plans, flows and messy thinking, like Miro with a bit of Canva.

- **Tools along the top:** select, pan, sticky note, shapes (square, circle, triangle, diamond, hexagon, star, pill, speech bubble), pen, connector, text, frame, mind map, picture, table, chart, comment, vote and timer. Keys: V, H, S, R, P, A, T, F, M, I and C.
- **Connectors stick to things.** Drag from one shape or note to another and the line follows when either moves. Lines can be straight, curved or elbow, with arrowheads at one end, both or neither, dashed, and labelled (double-click the line).
- **Double-click** empty paper to write text there. Sticky notes come only from the S key or the sticky-note tool.
- **Mind maps:** press M and click to place the main idea. Any idea, not only the main one, can grow: while you type in it, Tab adds a branch under it and Enter adds a sibling; with it selected, Tab and Shift+Enter do the same. New ideas are placed so they never overlap.
- **Library on the left:** elements (shapes, lines, stickers, charts, a table, a timer, a checklist, a date stamp), eight templates (Kanban, Flowchart, Mind map, Retro, SWOT, User journey, Weekly plan, Brainstorm), text styles, and uploads. Click to place in the middle, or drag onto the board.
- **The bar under a selection:** fill and ink colours, bold and text size, shape and line style, align and space evenly, lock, front and back, group (Ctrl G) and ungroup, duplicate and delete. Locked things can't be moved, edited or deleted until you unlock them.
- **Paper:** Theme (the app's colours), **B&W** (black ink on white) or **Night** (white ink on black), with dots, a grid or plain paper. B&W and Night draw everything in one ink.
- **Widgets:** charts (bars, line, donut, progress) from numbers you type or from the notes you made each day this week, tables, a countdown timer (big enough to read from across the room when you stretch it), numbered comments for yourself, and dot votes on notes and shapes.
- **Present** turns frames into slides, in reading order (Arrow keys, Esc to stop). With no frames, it shows the whole board.
- **Export** the whole board or the selection as a PNG picture or an SVG drawing. Fonts and pictures are embedded, so the file looks the same anywhere. On the phone, exports go to `exports/` in your Paroh folder.
- A minimap in the corner, undo and zoom at the bottom left, pinch and two-finger pan on touch.

- **AI mind map:** pick the ✦ tool, click the board and type an idea. A local model suggests the branches, and the map is made of ordinary shapes you can change.

Each board is `<vault>/boards/<id>.json`, and its pictures are copied into `<vault>/media/`.

## Local AI with Ollama

Every AI feature is off until you switch it on in **Settings → AI features**, and all of them talk only to Ollama on this computer (`127.0.0.1`). Install [Ollama](https://ollama.com/download), then pull the models Paroh suggests:

```bash
ollama pull qwen3.5:4b          # writing and chat
ollama pull nomic-embed-text    # Ask my notes and search by meaning
ollama pull qwen2.5-coder:1.5b  # quick code suggestions
ollama pull qwen2.5-coder:7b    # explain and fix code blocks
```

**Models on this laptop** in Settings shows which model does each job; Automatic picks the best one you have.

- **Ask Paroh** (Ask AI in the dock, the top bar's Local AI chip, or Ctrl K → Ask my notes). Ask a question and Paroh answers from your journal, notes and pages, with numbered sources you can open. Ctrl K → **Summarise this week** reads the last seven days. Answers stream as they are written, and Stop ends them.
- **Library** (Make side) is everything you have written, said, planned and drawn, in one place: notes, voice notes, pages, boards, journal days and tasks, with filters and a search. **✦ By meaning** finds things that mean the same, not just the same words.
- **Code help in Pages.** Inside a code block, **Explain** says what it does, **Fix** shows a corrected version and the changes before you replace anything, and **Ctrl Space** suggests the next lines as grey text (Tab takes it, Esc drops it).
- **AI mind map** on Boards, above.

The search index for Ask and By meaning is kept in Paroh's app folder (`~/.config/paroh/meaning/`), never in your vault, and is rebuilt from your files whenever something changes. Delete it with **Forget the index** under Ask my notes in Settings; it is read again the next time you ask. Ollama's own files are never touched.

## Website

The public website lives in `site/`: plain HTML, CSS and one small script, with no build step, no cookies and no analytics. It uses the app's Paper theme with Newsreader and Inter (copied into `site/fonts/` with their licences) and screenshots of the real app in `site/img/`. The download section asks GitHub for the newest published release and links straight to its `.deb`, AppImage and installer; until the first release it shows the build steps. `site/privacy.html` is the privacy policy for the Snap Store and Microsoft Store listings.

The **Website** workflow (`.github/workflows/pages.yml`) runs `node tools/check-site.mjs` (links, pictures and the feature counts) on every pull request that touches the site, and publishes `site/` to GitHub Pages on every push to `main`. It needs one setting, once: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

To look at it on your computer, run `python3 -m http.server -d site 8000` and open http://localhost:8000. The 404 page links from `/Paroh/`, the site's path on GitHub Pages, so it only looks right there.

When the app changes, change the site with it: the feature list in `site/index.html`, and `site/privacy.html` if Paroh starts sending anything new anywhere.

## Checks

```bash
npm run lint
npm run typecheck
npm test           # vault, frontmatter and domain logic
npm run test:a11y  # axe-core pass over the Canvas and Editor components
npm run build      # production build into out/
```

## Start here

1. PRODUCT.md — the master product constitution
2. docs/vision.md — the product philosophy and long-term intent
3. docs/architecture.md — technical decisions and constraints
4. docs/folder-structure.md — repository and vault layout
5. docs/design-system.md — visual language and tokens
6. docs/roadmap.md + docs/tasks.md — current plan and progress
7. docs/decisions.md — the smaller, documented product decisions

## Licence

Copyright © 2026 K S Pankaj.

Paroh is free software: you can share and change it under the terms of the GNU General Public
License, version 3 only (GPL-3.0-only). It comes with no warranty. The full text is in `LICENSE`.
