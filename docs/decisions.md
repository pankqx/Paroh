# Decisions Log

> `architecture.md` holds the big, load-bearing decisions. This file holds the smaller ones — naming calls, small trade-offs, things that would otherwise get silently re-litigated because nobody remembers why they were decided. Add an entry whenever you make a non-obvious call that isn't big enough to earn a section in `architecture.md`.

**Format:** Date · Decision · Reasoning · Alternatives considered (brief)

---

### 2026-07-28 — App named "Paroh," project restructured
Renamed from the working title "Inklight" to "Paroh." Structure reorganized per the priority-ordered `docs/` layout (vision → architecture → folder-structure → design-system → feature-specs → ...) instead of building all docs at once, to avoid the "random docs written for the feeling of progress" failure mode.

### 2026-07-28 — No Wine, native builds only
Platform strategy decided: Electron with native `.deb`/`.AppImage` (Ubuntu) and `.exe`/`.msi` (Windows) from one codebase, built via CI for the Windows target. Rejected running a Windows build under Wine on Ubuntu — full reasoning in `architecture.md` §Platform Strategy.

### 2026-07-28 — Canvas is light, not dark
Corrected an earlier assumption (made while drafting `PRODUCT.md`) that Canvas mode was a dark dashboard. Re-examination of the reference screenshots showed Canvas is light/warm with dotted texture and white cards, with only the Healing Prompt card intentionally dark for contrast. `design-system.md` reflects the corrected version; confirmed acceptable by the project owner on 2026-08-09.

### 2026-07-28 — Plugin architecture kept to four seams, not built
Per explicit feedback: removed detailed plugin implementation planning from `architecture.md` in favor of four minimal seams (Tiptap extensions, `AIProvider` interface, Prompt Packs, `VaultAdapter`). A full plugin system is deferred to Phase 10+, tracked in `future-ideas.md`.

### 2026-08-09 — "Horizons" and "Chapters" naming
Yearly life-timeline feature named "Horizons" instead of "Yearly Planner" — the word "planner" implies deadline pressure that contradicts `vision.md`. Monthly reflection feature named "Chapters" (not "Monthly Planner" or "Monthly Magazine") to keep the same story-based naming register as Horizons. Sidebar reorganized into "Today" and "Reflect" groups to accommodate both without overcrowding a flat list.

### 2026-08-09 — Life Stories have no percentage/progress field
Horizons' Life Story data model deliberately excludes a `progress_percent` field. Status is a narrative state (`dreaming` / `in-motion` / `living-it` / `let-go`) instead. This is enforced by the file format itself, not just UI convention, per the reasoning in the original Horizons discussion: humans remember life as stories, not completion percentages.

### 2026-08-09 — Chapters' AI narrative summary deferred, local stats shipped first
Chapters' mood landscape, entry count, streak, and word-frequency stats are fully local and computed from existing data — no AI required, shippable in Phase 5. The "Editor's Note" AI-generated narrative summary is explicitly deferred to Phase 8, gated behind the same opt-in `CloudAIProvider` consent model as every other AI feature.

### 2026-08-10 — Paroh product direction consolidated before implementation
Paroh is being developed as an offline-first Personal Operating System whose journal is the heart of the experience. The confirmed direction includes a customizable dashboard, a visual Canvas, built-in and custom templates, daily/weekly/monthly/yearly reflection rhythms, Life Operating System evolution, deferred handwriting/drawing, a short calm opening experience on first launch, Ubuntu-first implementation focus, and future cross-platform support that does not force premature implementation.

This consolidation was made before any implementation began so future AI coding sessions have one coherent product direction and do not interpret conflicting documentation as separate product requirements.

### 2026-08-09 — Deep zoom (Year→Quarter→Month→Week→Today) deferred for Horizons v1
The original brainstorm's Google-Maps-style continuous zoom is a genuinely good long-term goal but a significant engineering lift. v1 ships Year and Quarter zoom only; deeper zoom levels are tracked in `future-ideas.md` for a later phase once the core timeline interaction is proven with real users.

### 2026-10-02 — Phase 1 implementation choices
- **electron-vite** builds main, preload and renderer from one config; simpler than wiring three Vite builds by hand.
- **tiptap-markdown** serializes the editor to Markdown, with raw HTML disabled so pasted rich text is reduced to Markdown.
- **Unknown frontmatter keys are preserved** on save (`Entry.extra`), so files from a newer version or edited by hand never lose data.
- **No SQLite yet.** Phase 1 lists entries by walking the month folders; the FTS5 index arrives with search in Phase 2.
- **`renderer/application/` and the event bus are not created yet.** Phase 1 has no cross-feature events to publish; they are added when the first one is needed, per "don't pre-abstract" in coding-standards.md.
- **Fonts come from `@fontsource`** packages, bundled into the app at build time, so nothing loads from a CDN.

### 2026-10-02 — Phase 2 implementation choices
- **`node:sqlite` instead of better-sqlite3.** Electron 44 ships Node 24, whose built-in SQLite includes FTS5. No native module means no `electron-rebuild` and nothing to compile per platform.
- **The index stores plain text**, not Markdown, so search snippets never show `**` or `[[`.
- **Wikilinks stay plain text in the document** and are only decorated in the editor, so Markdown round-trips untouched. The serializer is told not to escape them, keeping files Obsidian-compatible. Targets resolve to a date first, then to the newest entry with that title.
- **Own saves vs outside edits** are told apart by mtime: after every save the index holds the file's mtime, so the watcher ignores the echo.
- **Mood tints calendar dots now** (design-system.md listed this for Phase 3) because the Calendar page needed it anyway.

### 2026-10-02 — Phase 3 implementation choices
- **Answers PRODUCT.md open question 1 the way feature-specifications.md already did:** habit completions live in each day's frontmatter (`habits_snapshot`), habit definitions and tasks in `.paroh/*.json`. The index gained a `habits` column (index version 2, rebuilt automatically) so streaks and heatmaps don't re-read every file.
- **Habit ids are readable slugs** (`walk-outside`) because they appear in entry files people may open in other editors.
- **A streak doesn't break on an unfinished today**; it counts back from yesterday until today is ticked.
- **Audio is streamed to disk in one-second chunks** over IPC rather than saved on stop, so a crash keeps the recording. Playback reads the file over IPC into a blob URL instead of opening a custom protocol or `file://` access.
- **A reflection from the nudge also moves the task to today**, so a nudged task never shows the nudge twice in a row.
- **JSON stores refuse to overwrite a file they can't parse**, and writes are serialized per store so quick clicks can't lose an update.

### 2026-10-02 — Phase 4 implementation choices
- **Five prompts per week-block, 120 in total,** written in the style of PRODUCT.md §7.2. Every prompt is an open question; none asks about diagnoses, symptoms or self-harm, and the page carries a permanent "journal, not therapy" note with a signpost to crisis lines and professionals.
- **Today's prompt is computed in the renderer** from the bundled library, entry dates and prompt history, instead of the `prompts.today/skip/selectManually` IPC sketched in api.md. Skipping and picking are ordinary entry saves of `prompt_id` / `prompt_skipped`, so there is one write path and no prompt state outside the Markdown files.
- **Days of use = days with an entry before today.** Counting only earlier days keeps today's prompt stable even after today's entry is created. A skip creates today's entry, so it counts as a day of use.
- **"Write about it" on a day that already has writing** puts the prompt above it rather than starting a second entry, since there is one file per day.

### 2026-10-02 — Phase 5 implementation choices
- **Chapters reads that month's files directly** (`chapters.month`) instead of the index, because the most-used word needs full bodies. This also covers the spec's "fall back to a filesystem scan" case. Everything else is computed in `renderer/domain/chapters.ts`.
- **Blockquotes are left out of word counts**, so a seeded healing prompt doesn't become the month's "most-used word."
- **Life Stories gained one optional key, `when`** (`2027` or `2027-Q2`), because the spec's timeline needs somewhere to place a story but the file shape only had `created`. A story spans `created` to the end of `when`, or to today when there is no `when`. There is still no progress field.
- **Horizons is not watched for outside edits** in v1; it reloads each time the page opens. Entries remain the only watched files.
- **Dragging cards between periods is deferred.** The editor's "when" field does the same job and works by keyboard; drag can come in the polish phase.

### 2026-10-03 — Phase 6 implementation choices
- **A built-in ZIP writer and reader** instead of a dependency. The format needs only store and deflate, Node has `zlib.crc32`, and every byte of the user's safety net stays inspectable in one file. Archives are checked readable by Python's `zipfile` in the tests.
- **Exports leave out `.paroh/index.db`**, since the index is rebuilt from the files on first open.
- **The main process remembers the folder awaiting confirmation**, so the renderer can confirm a choice but never name an arbitrary path for Paroh to write into.
- **electron-builder's old `@electron/get` is overridden to 5.x** (the version Electron itself uses), which removes a high-severity advisory in `http-cache-semantics` that has no patched release. It only affects the packaging tool, never the shipped app.
- **Renderer libraries moved to devDependencies.** Vite bundles them, so shipping their `node_modules` again only made the installer bigger.
- **Accent colour and dark mode wait.** The spec lists them "once available"; the design system has no dark tokens yet.

### 2026-10-03 — Phase 7 implementation choices
- **NSIS, per user, not one-click.** No admin prompt, and the person can see and choose where it goes. MSI was dropped from the workflow's artifact list because nothing builds one; NSIS is electron-builder's default and supports updates later.
- **Windows runs the whole unit suite in CI** rather than a separate Windows-only test set, so any path or file-locking difference shows up as a normal red check.
- **Single-instance lock on every platform.** Two windows on one vault would mean two watchers and two indexes racing on the same files.
- **Unsigned for now.** Signing needs a certificate only the project owner can buy; `docs/windows-qa.md` tells testers how to get past SmartScreen.

### 2026-10-03 — Phase 8 implementation choices
- **The person's own Anthropic key, no Paroh server.** There is nothing in between to trust or pay for. The key is encrypted with Electron's `safeStorage` in the config folder, so an exported or synced vault never carries it.
- **Claude Opus 5.5 at low effort, with server-side fallback.** A month's note is short; low effort keeps it quick and cheap. `fallbacks: "default"` lets Anthropic retry a classifier decline on its recommended model instead of failing.
- **Notes live in `<vault>/chapters/`** as Markdown with frontmatter, so they export, sync and read like everything else. Nothing is written until the person keeps a draft.
- **Transcription runs in the renderer on ONNX Runtime Web (WASM), not a native module.** `onnxruntime-node` downloads extra binaries at install time and would need per-platform packaging; the WASM build runs everywhere Electron does, including the planned Capacitor app. The native `onnxruntime-node` and `sharp` packages Transformers.js lists are replaced with empty stubs (`tools/stubs/`, npm `overrides`) because they are never used.
- **The main process downloads the model**, keeping every network call in main per `security.md`; the renderer reads the files through a read-only `paroh-model://` scheme with path-escape checks. Whisper base (multilingual, 8-bit, about 80 MB) balances quality and download size.
- **Transcripts go in `.paroh/audio.json`, not the entry body.** The person decides what enters their writing; the search index keeps transcripts findable on their own.

### 2026-10-03 — Phase 9 implementation choices
- **One React app, two hosts.** The phone runs the exact renderer bundle; only `window.paroh` differs. On the desktop it is the IPC bridge, on the phone it is `mobileApi.ts`, which calls the same vault services in the WebView. No second codebase, as `architecture.md` §Mobile Reuse Strategy planned.
- **The swap happens at a `VaultFs` interface, not inside each store.** Every store and the `VaultAdapter` take a `VaultFs`, so the atomic save pipeline (write temp, read back, validate, replace) is the same code on both platforms. A contract test holds the two implementations to the same behaviour.
- **An in-memory search index on phones.** `node:sqlite` does not exist in a WebView and a native SQLite plugin adds a second schema to keep in step. A personal journal is small enough to index on launch, and the index is disposable by design.
- **Android first.** It can be built on Linux CI; iOS needs a Mac. The `Documents/Paroh` folder is where sync apps can reach it.
- **Desktop-only features say so on the phone** instead of half-working: export/import (the phone folder is already plain files), the reminder (needs a notification plugin) and the AI features (key storage and the speech model need their own phone work).

### 2026-10-03 — Redesign: one hand-made design system, not five libraries
Pank asked for a much richer UI and named Lucide, Tailwind, Phosphor, shadcn/ui and 21st.dev as references. Paroh keeps its own token-based CSS and borrows the patterns (component shapes, motion, glass, focus rings) rather than installing all of them: mixing several kits is what makes an app look generated, and rewriting every screen into Tailwind classes would have cost the new features. Lucide is the one icon set (Phosphor would be a second visual language); `motion` handles screen and layout animation. The theme (Ivory, Midnight or system) is a per-device choice in localStorage, like a reading lamp, so it never syncs a laptop's dark mode onto a phone.

### 2026-10-03 — Journal pages: media beside the entries, covers in frontmatter, an on-device "Make it beautiful"
- **Photos, video and sound are copied into `<vault>/media/YYYY-MM/`** and embedded with ordinary Markdown image syntax (`![caption](media/2026-10/sunset.jpg "wide")`); the title slot carries the layout (normal, wide, full). The file stays readable in any Markdown app, and syncing or exporting the vault carries the media with it. Linking to files elsewhere on disk was rejected: they break when the folder moves.
- **The cover is `cover:` (a media path or `gradient:<id>`) plus `cover_y:` in frontmatter.** Gradients need no file, so every page can have a cover.
- **The editor's Markdown now allows inline HTML** so highlight colours, text colours and underline survive a save. Scripts, iframes and other unknown tags are dropped by the schema on load, so a pasted page cannot run code.
- **"Make it beautiful" is rules, not a model.** Pank asked that no data leave the device. A rule-based tidy (capitals, punctuation, lists, headings, a Plan checklist with dates, a Grateful-for list) is instant, predictable, always undoable and never invents words. A local language model would be a large optional download and was left for later.

### 2026-10-03 — Tasks gain an explanation, priority and comments; habits gain a colour
- **All new task fields are optional keys in `.paroh/tasks.json`** (`notes`, `priority`, `comments[]` with an ISO time), so older files read unchanged and no schema bump is needed. The deadline is the existing `dueDate`. A repeating task carries its explanation and priority to the next instance; comments stay with the instance they were written on.
- **Comments are a running log, not a chat.** Each is timestamped and can be deleted; there is no editing, which keeps the record honest in the same spirit as the habit history.
- **Habits get an optional `color`** from a fixed palette of six inks, so cards, rings and heatmaps stay in the design system in both themes. Habits without one take a colour by position.

### 2026-10-03 — Boards: a hand-built canvas, one JSON file per board
- **Boards live in `<vault>/boards/<id>.json`** (readable ids, like habits), with pictures copied into `media/` like journal pages. They export and sync with the rest of the vault, and a board can be read or repaired by hand.
- **Built on plain DOM and SVG, not a whiteboard library.** tldraw and Excalidraw are large, bring their own look and file formats, and tldraw's licence needs a key for production use. Paroh needs notes, text, shapes, pen, arrows, pictures and a few widgets in its own visual language; the camera, history and hit-testing are a few hundred lines with tests.
- **Whole-list undo snapshots**, not operation diffs. Boards are small enough, and snapshots cannot drift out of sync with what's on screen.
- **Saved 0.7 s after the last change, and at once when the board is closed**, so leaving mid-edit never loses work.
- **On touch, one finger on empty paper pans and two fingers pinch-zoom**; on a mouse, dragging empty paper draws a selection box and the wheel pans.

### 2026-10-03 — Planners: one month and one year, woven from what's already there
- **Plans and goals live in `.paroh/planner.json`** (events with an area, optional end date, time, note and milestone flag; goals per month `YYYY-MM` or year `YYYY` with a 0–100 progress). Older vaults simply have no file yet.
- **The planners sit beside Horizons and Chapters, not inside them.** Horizons are long-range life stories and Chapters look back; the planners are for dates. Merging them would have meant a schema change to both for little gain.
- **Tasks and entries are read, not copied.** The month shows To-Do deadlines and the days you wrote; the year marks written days in gold. Nothing is duplicated, so nothing drifts.
- **Multi-day plans keep one row across a week** (and one lane across the year ribbon), so they read as bars rather than repeated chips.

### 2026-12-12 — Paroh 2 look and shell: Forest, Mind and Make, no glass
- **Six palettes and three type styles replace Ivory and Midnight.** `data-palette` (forest, sage, ocean, dusk, filament, pixels) and `data-type` (calm, modern, warm) on `<html>`; `data-theme` (light or dark) is derived from the palette for the few rules that care. Forest is the default because the owner works with dark, green screens and does not want white. Saved choices migrate: Ivory becomes Sage, Midnight becomes Forest.
- **Two sides instead of three nav groups.** Mind holds Today, Journal, Habits, Audio logs and Look back; Make holds Boards, Planner and Tasks (Notepad, Pages and Library arrive in later parts). Pages that belong together become section tabs (Today: write and prompt; Journal: calendar and entries; Look back: chapters and horizons), so no screen was rewritten to merge them.
- **Each tool owns one soft tint** for its icon, chips and washes; body text is never tinted, and the accent marks the one thing to do.
- **No glassmorphism.** Every surface is solid; all `backdrop-filter` and blur transitions were removed. `--surface-glass` remains only as an alias of `--surface`.
- **Ubuntu 22.04 to 26.04 from one `.deb`.** Build on 22.04, list `t64` and pre-`t64` names as alternatives, rely on electron-builder's AppArmor profile, and test-install on all three in CI. The AppImage drops Chromium's sandbox only where AppArmor restricts user namespaces, since it cannot install a profile.

### 2026-12-12 — Notepad: Noting AI merged, on-device dictation, local AI only
- **Notes are Markdown, one file each, in `<vault>/notes/<id>.md`**, with readable frontmatter (title, tags, pinned, archived, times, spoken seconds). Ids are sortable timestamps (`2026-12-12-164105-k3fz`), so a title change never renames a file. AI-written lines start with `✦ `, so the file itself says which lines came from the model. The original dictation, earlier versions and the summary live in `.paroh/notes/<id>.json`, written before the Markdown, so a crash between the two never leaves new text without its history.
- **Notes are flat lines (paragraph, heading, numbered, bullet, checkbox, quote), not a rich-text tree.** That is Noting AI's typewriter model: dictation, the symbol dock and the AI tools all work line by line, and Pages (part 3) is where rich documents go. The editor is a small hand-built one with its own undo, because rebuilding a line (when a list continues) wipes the browser's undo.
- **Dictation uses Whisper on this computer, not the Web Speech API.** Electron has no Google speech service, and nothing spoken should leave the laptop. Audio is cut into phrases at the pauses, each phrase is transcribed in order, and a tapped symbol waits behind the phrase before it, so it still lands after those words. The symbol replaces Whisper's own punctuation guess instead of stacking on it.
- **AI is Ollama on loopback only, behind its own switch.** Noting AI's Gemini calls are gone. Only the note's title and lines go to `127.0.0.1`. Even when `OLLAMA_HOST` points elsewhere, Paroh uses loopback. Replies are asked for with a JSON schema and `think: false` (thinking models spend minutes on a comma otherwise), stepping down for older Ollama versions. Every result is a preview first; a kept change saves the previous version and offers Undo.
- **Read aloud uses the system voices for now** (Chromium needs `--enable-speech-dispatcher` on Linux). Noting AI's soft neural voice needs its own model download, so it comes with the local AI part.
- **The quick note is a second, frameless window**, opened by a global Ctrl+Alt+N where the desktop allows it, and by `paroh --quick-note`, which works as a custom Ubuntu shortcut on Wayland and starts Paroh if needed. The Wayland global shortcuts portal is enabled where the desktop has it.

### 2026-12-12 — Pages: Markdown pages, JSON databases, blocks other apps can read
- **A page is `<vault>/pages/<id>.md`** with frontmatter for the tree (parent, order), favourite, tint, cover, properties, template and trash time. Ids are sortable timestamps, so renaming or moving a page never renames a file. The tree is rebuilt from `parent` and `order`; moves renumber siblings and refuse cycles; trashing a page trashes the pages inside it, and restoring brings back the ones trashed with it. Version history is a sidecar, `.paroh/pages/<id>.json`, with at most 40 versions, one kept when the text changed and the last one is older than ten minutes (a blank page keeps none).
- **Rich blocks are stored in forms other Markdown tools already show**, so the files stay readable outside Paroh: `> [!tip]` callouts (Obsidian and GitHub), `<details>` toggles, `$…$` and `$$…$$` maths, GitHub tables, and `<div data-columns>` with Markdown inside (CommonMark HTML blocks with a blank line before the Markdown). Paroh-only blocks (a database, a page card, an embed) are one `<div data-…>` line with a readable title. The editor reads HTML only into these known blocks; anything else, such as a `<script>`, is dropped by the schema.
- **Databases are JSON, not Markdown tables.** A database has typed properties, option colours, views with their own filter, sort and hidden columns, and up to 5,000 rows with notes; a Markdown table can't hold that without loss. One file per database in `<vault>/databases/<id>.json`, so a page only holds a one-line reference and the same database can appear on several pages. In the window there is one shared copy of each open database, so two views never overwrite each other; edits show at once and save after a short pause, one save at a time.
- **Rows are records with notes, not full pages.** Making every row a page would mean hundreds of files per database and a second tree to keep in step. A row opens in a side sheet with its properties and notes.
- **Backlinks come from three places**: other pages (their `[[links]]` and page cards), notes, and journal entries through the existing link index. Wikilinks resolve to a page by title or id first, then a note, then a journal day; a link to nothing makes a new page.
- **Embeds are cards, not live frames.** A board, note or day opens where it lives, and a web link is only kept when it is `https://` and opens in the browser. Nothing is fetched to draw a preview, which keeps pages offline.
- **KaTeX runs with `trust: false`** and expansion limits, so a formula can't add links or pictures, and a pasted formula can't hang the editor. No syntax highlighting in code blocks for now: it would need another dependency for little gain.

### 2026-12-13 — Boards, Paroh 2: connectors stuck to items, one ink for B&W, exports drawn as plain SVG
- **The board file stays `schema_version: 1`.** Every new field is optional (tone, lock, group, votes, bold, dash, mind) and the new kinds (connector, sticker, chart, table, comment, timer) sit beside the old ones, so older boards open unchanged. The old free `arrow` still draws; new lines are connectors.
- **A connector stores its two ends, each either stuck to an item id or a free point, plus where the end last was.** Its route is worked out when drawing: each stuck end leaves from the side of its item that faces the other end, and straight, curved and elbow routes are computed from those sides. The stored points are refreshed on save, so a connector whose item was deleted keeps its last position, and deleting an item deletes the connectors stuck to it.
- **B&W and Night are a way of drawing, not a recolouring.** The colours you picked stay in the file; on B&W and Night every fill is the paper and every line is the one ink (solid-ink fills stay solid). Switching back to Theme brings the colours back.
- **Mind maps are ordinary shapes and curved connectors**, marked `mind`, so they can be restyled, moved and exported like anything else. Tab adds a branch on the side away from the node's parent (or on the root's emptier side) below its siblings; Shift+Enter adds a sibling.
- **Templates and library elements build ordinary items**, centred where you drop them. A template is only a head start.
- **Export draws the board itself as SVG with native shapes and text, not by screenshotting the window.** Text is wrapped using the browser's font measurements, fonts are embedded (loaded only when exporting), and pictures are inlined from the vault. With no HTML inside, the browser can turn the SVG into a PNG without refusing to read it back, and the file shows the same in any viewer. Comments are notes to yourself and are left out. The main process writes only data that is really a PNG or an SVG, to a place you choose; the phone app writes to `exports/` in the vault.
- **Present uses frames as slides in reading order** (rows top to bottom, then left to right), fitting each one to the screen and dimming the rest. It uses full screen where the system allows.
- **The AI mind-map tool waits for the local AI part**, which brings the Ollama models it needs.

### 2026-12-13 — Local AI, Paroh 2: one Ollama client, a meaning index outside the vault, a GPL-free neural voice
- **One loopback Ollama client in main for every feature**, with a model per job: writing and chat, embeddings (Ask my notes), quick suggestions and code. A job uses the model picked in Settings, or the best installed fit (the smallest coder for suggestions, the biggest for code, nomic for embeddings). Picks live in `settings.json` as `aiModels`; the Notepad's old `localStorage` choice is moved into "Writing & chat" once.
- **The meaning index is a cache, kept in the app folder, not the vault**: `<userData>/meaning/<hash of the vault path>/<model>/index.json` and `vectors.f32` (normalised float32, one row per passage of about 900 characters). It is rebuilt from the files when they change (by modification time), so it never needs syncing and a different embedding model gets its own index. Search is a dot product over a few thousand rows, which needs no vector database.
- **Answers cite their sources by number.** Ask sends the question with the six closest passages (at most two per source, and only those above a similarity floor) and asks the model to cite `[n]`. Only numbers that match a real source become links, so a made-up citation stays plain text. With nothing close enough, Paroh says so instead of asking the model.
- **Answers stream over an event (`localAiAskEvent`) keyed by an id**, so Stop, a closed panel or a second question never mix up text. Code Fix asks for JSON (`{code, changes}`) and shows a preview; nothing in a page changes until you choose Replace.
- **Next-line suggestions use Ollama's fill-in-the-middle** (`/api/generate` with a `suffix`) on the quick coder model, capped at six lines, shown as a ProseMirror widget that is never part of the document until Tab.
- **The AI mind map asks for a JSON tree and lays it out with the existing mind-map shapes**, branches alternating sides and sized to their sub-branches so nothing overlaps.
- **The neural voice is Kokoro-82M (Apache-2.0) on ONNX Runtime Web, in workers.** kokoro-js would bring `phonemizer`, which bundles espeak-ng (GPL-3.0), so Paroh ports the dictionary half of misaki (Kokoro author's G2P, Apache-2.0) to TypeScript instead: the gold and silver US dictionaries, stress rules, -s/-ed/-ing, numbers and the "the/to/a" context rules. A few word cues stand in for spaCy's tagger, and unknown words are split into known parts or read by spelling rules. The dictionaries come from GitHub pinned to a commit and are checked against SHA-256 sums; the model and voices come from Hugging Face, like the speech model, into the app folder.
- **Two single-threaded workers on machines with six or more cores.** The page is not cross-origin isolated, so ONNX Runtime can't use threads; two workers make sentences in turn, a few ahead of playback, and the first sentence is cut at a comma so sound starts sooner. Warmth is a low-shelf lift and a high-shelf cut in Web Audio. The workers are let go two minutes after the last sentence, so the few hundred MB they use are returned.

### 2026-12-13 — Spellcheck: ship the English dictionaries instead of letting Chromium fetch them
- **Chromium on Linux downloads its spelling dictionary from Google on first use.** That request carries no text, but it is still the app reaching a server nobody switched on, so it goes.
- **Paroh ships Chromium's own British and American English `.bdic` files, unchanged**, from Electron's `hunspell_dictionaries.zip` for the Electron version in use, and copies them into `<userData>/Dictionaries` before the app is ready, where Chromium finds them and skips the download. An existing copy of the same size is left alone; a damaged one is replaced.
- **They are used under MPL 1.1**, one of the three licences Chromium offers for them (MPL 1.1, GPL 2.0, LGPL 2.1). MPL covers only those two files, not Paroh's code; the licence text and where their source lives ship next to them.
- **British English unless the system asks for American**, because that is how English is written in India and most of the world. Other languages are not shipped; asking for one fails locally (`http://127.0.0.1:9/`) rather than reaching Google.
- **Windows and macOS are left alone**: Electron uses the system spellchecker there, which needs no download.

### 2026-12-14 — In-app updates from GitHub Releases, off until switched on
- **electron-updater with the GitHub provider**: no update server to run; the releases already live with the code. It handles the `.deb` (`dpkg -i` through `pkexec`), the AppImage and the Windows NSIS installer, and checks each download's SHA-512 against the release's `.yml`.
- **Off by default**, because checking is a request to GitHub and Paroh's rule is that nothing leaves the device until the person turns it on. When on, Paroh checks 30 seconds after start and every six hours, and only *says* a version is out: downloading (about 110 MB) and installing each wait for a click, because the person may be on a metered connection and installing needs the system password.
- **Releases are drafts until a person publishes them.** The Release workflow (on a `v*` tag that must match `package.json`) creates one draft, then the Ubuntu and Windows jobs upload into it, so two jobs never race to make two releases. Everyday builds pass `--publish never`.
- **Store copies don't self-update**: the Snap Store, the Microsoft Store and Flathub update apps themselves, and a self-updating copy inside a store sandbox would fight the store.
- **electron-updater is loaded only on first use**, through `import()`. It is CommonJS and defines `autoUpdater` as a getter, which Node's `import()` doesn't list as a named export, so Paroh reads it from the module's default export; an end-to-end test (0.1.0 installed, 0.1.1 served locally, updated in place to 0.1.1) caught this.

---

## Template for New Entries

```
### YYYY-MM-DD — Short decision title
What was decided. Why. What alternative(s) were considered and rejected, briefly.
```

### 2026-12-14 — Photos and videos are kept with what they belong to
- **One folder per page, note, day and board** (`media/pages/<id>/`, `media/notes/<id>/`, `media/journal/<date>/`, `media/boards/<id>/`) instead of one folder per month, so a page's pictures are easy to find, move or back up with it, and go when it goes. Older files stay in `media/YYYY-MM/`; nothing is moved.
- **Deleting for good removes the folder only when no file left links into it.** A duplicated page still points at the original's pictures, so they stay until the last page that shows them is deleted. Moving to the trash removes nothing.
- **In the Notepad a photo or video is a block of its own** (`![caption](media/notes/…)` on its own line), not inline: the editor's lines stay plain text, the caption is an ordinary line to type or dictate into, and Backspace never merges a photo into text. The AI tools never see or make photo blocks; a whole-note rewrite keeps them.
- **The camera is the page's own `getUserMedia`**, granted only to Paroh's pages and only while the camera window is open. Photos are JPEG at the camera's full size; videos are WebM at 2.5 Mbit/s and stop at ten minutes, which stays under the 300 MB a single file may be. The preview is mirrored like a mirror; the photo is not.

## Tasks and habits in Markdown (December 2026)

- **Tasks live in `Tasks.md` and habit definitions in `Habits.md`, at the top of the vault**, so they can be read and edited in any Markdown editor. Tasks use the checklist style that Obsidian's Tasks plugin reads (`- [ ] Text ⏫ 🔁 every week ➕ created 📅 due ✅ done 🆔 id`), with subtasks (indented `- [ ]` lines, each with its own 🆔), notes, comments and the stall reflection as indented sub-items. Ticking every subtask does not complete the task; the screen asks first. A task or habit typed by hand without an id gets one the next time Paroh saves the list.
- **The old `.paroh/tasks.json` and `.paroh/habits.json` are read once**, written out as Markdown and renamed to `*.json.migrated`, so nothing is lost and they are never read twice. A JSON file that cannot be read still stops Paroh from writing, as before.
- Habit completions stay in each day's entry frontmatter (`habits_snapshot`), unchanged.

## A calm journal first (December 2026)

- **Paper and Book are the new look, applied once.** The first launch of this version clears the saved palette and type style one time (`paroh.look.v3`) so everyone sees Paper; any pick made afterwards is kept. All earlier themes stay.
- **A labelled sidebar replaces the rail and the Mind / Make switch.** Rooms are grouped as Write, Plan and Remember. The floating menu is kept as a choice in Settings → Layout for people who liked it.
- **Make it beautiful runs only on Ollama on this computer**, under the existing `notepad-ai` switch (now called Writing AI) rather than a new one, because it sends the same thing to the same place as the Notepad tools. The entry is split around photos, videos, dividers and code blocks, so those never reach the model and never move. The prompt forbids new facts, people or feelings and keeps the first person. The result replaces the text in the editor, so Ctrl+Z and Undo both bring the original back.
- **Voice typing in the journal reuses the Notepad's on-device speech model** (`transcription`), so there is one download and one switch.
- **The page style is per computer, not per entry** (localStorage `paroh.page`), so it never changes the Markdown files.

## The calendar stays white (December 2026)

The calendar follows the white calendar from Planzer: endless months, a quiet colour per month, a black badge for today and a side panel for the picked day. It always uses the Snow palette, whatever theme is on, because a planner reads best on white paper and a dark grid of dates is hard to scan. The calendar is out of Labs and sits under Plan, next to Tasks and Habits. What each day shows is a choice saved on the device, and it starts with plans and the journal only, so the grid stays calm.

## Notes and Pages in one section (December 2026)

The Notepad and Pages are one section, Notes, with one list on the left. Quick notes and pages keep their own file formats and editors, so nothing in the vault changes and no data moves. A page opens beside the Notes list, and the page tree folds into a drawer there. Notes keep folders and tags, as the owner chose over tags only; tags nest with a slash, like Bear. Pages share the notes' folders, as the owner asked: a page keeps a `folder` line in its frontmatter, and folder renames and removals refile pages along with notes. A page's folder is separate from its place in the page tree, so a sub-page can sit in another folder than its parent. Pages have no tags, so a tag shows notes only.

## The journal reads as a story (December 2026)

After StoryPad, which the owner used and liked, the Journal opens on a Timeline instead of the calendar: entries newest first, grouped by month, with an "On this day" row for the same date in earlier years. On 28 February in a year without a 29th, entries from 29 February show too, so they never go missing. The calendar stays one tab away. Blank entries offer a handful of templates; each is plain Markdown headings, so an entry made from one is an ordinary file, and nothing about the template is stored.

## Habits, audio logs and Look back, simpler (December 2026)

The owner asked for a simple habit tracker, audio logs and look-back. Habits became a list of quiet rows: tick, name, two weeks of dots and the streak. The rings, the per-habit stat grid and the half-year heatmap were too much on one screen, so the numbers and squares moved behind a **Details** button on each habit, and the add form behind **New habit** (it shows straight away when there are no habits). Audio logs are grouped by the day they were recorded, and the shortcut hint moved to the empty state. Chapters and Horizons were two tabs that read like two features; they are now one **Look back** with a Month / Life stories switch in the page head. The views keep their names (`chapters`, `horizons`) so links, Ctrl K and old shortcuts still work, and nothing in the vault changed.

## Paroh updates itself, stores update theirs (December 2026)

The owner asked for Paroh to update on its own. Checking GitHub stays off until switched on, because nothing leaves the laptop unless the person turns it on. Once checking is on, **Update by itself** is on unless switched off: a found version downloads in the background and a small corner card offers Restart now or Later. The AppImage and the Windows build also install on close. The .deb never installs on close, because Ubuntu's password prompt would appear after the window has gone; it installs on Restart now. Copies from the Snap Store and the Microsoft Store are left to their store. The Microsoft Store gets an MSIX package rather than the signed-.exe route, because the Store signs MSIX itself and an individual outside the USA and Canada would otherwise need a paid certificate.

## Claude reads the vault through a small connector (December 2026)

The owner asked to connect Paroh to Claude, like Obsidian, so Claude knows him and his pages and spends fewer tokens. The connector is an MCP server in `mcp/` that runs outside the app, on the same computer, and reads the vault files directly. It has no dependencies, so it runs with plain `node` and packs as a Claude desktop extension; that is why it carries its own small frontmatter reader instead of the `yaml` library, and why it only reads YAML and never writes it. Tokens are saved by an overview first, then ranked search with short snippets, then full reads of only the pages needed, in parts. It is read-only unless the person switches writing on, and even then it can only create notes, append to a journal entry and add a task, each marked `✦` like the AI lines in Notes, so nothing the person wrote is edited or deleted. Money files, media, boards, databases, trashed pages and `.paroh/` stay out, because what Claude reads becomes part of a chat with a cloud service.
