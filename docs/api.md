# API — IPC Contract Reference

> This is the single source of truth for every channel between the renderer and main process, mirroring `src/shared/ipc-contract.ts` exactly — if this document and that file ever disagree, the file is buggy and needs fixing, not this document. Every entry here should be directly traceable to a function in `preload/bridge.ts`.

All channels are invoked from the renderer as `window.paroh.<namespace>.<method>(...)`, per `architecture.md` §IPC & Process Boundary. None of these are reachable via a generic `ipcRenderer.invoke` call — only through this explicit, typed surface.

---

## `entries`

| Method | Signature | Description |
|---|---|---|
| `save` | `(entry: Entry) => Promise<Result<Entry, SaveError>>` | Runs the full atomic save pipeline (`architecture.md`) |
| `load` | `(date: string) => Promise<Entry \| null>` | Loads a single entry by date; `null` if none exists |
| `delete` | `(date: string) => Promise<Result<void, DeleteError>>` | Requires prior UI confirmation per `ui-rules.md` Rule 7 |
| `list` | `(range?: DateRange) => Promise<Result<EntrySummary[]>>` | Lightweight list for Calendar/All Entries, served from the index |
| `backlinks` | `(date: string) => Promise<Result<Backlink[]>>` | Entries whose `[[links]]` point here, by date or title |
| `resolveLink` | `(target: string) => Promise<Result<string \| null>>` | Wikilink target to entry date |

## `search`

| Method | Signature | Description |
|---|---|---|
| `query` | `(text: string, filters?: SearchFilters) => Promise<SearchResult[]>` | FTS5-backed, per `architecture.md` §Search & Indexing |
| `rebuildIndex` | `() => Promise<Result<void, IndexError>>` | Manual trigger, also called automatically on detected corruption |
| `tags` | `() => Promise<Result<{ tag: string; count: number }[]>>` | Tag list with counts, for filters |

## `vault`

| Method | Signature | Description |
|---|---|---|
| `info` | `() => Promise<VaultInfo>` | Current vault folder |
| `choose` | `() => Promise<VaultInfo \| null>` | Folder picker; reopens the index for the new vault |
| `onChanged` | `(listener: (change: VaultChange) => void) => () => void` | Entry files changed outside the app, or the vault was switched |

## `habits`

| Method | Signature | Description |
|---|---|---|
| `list` | `() => Promise<Habit[]>` | Includes archived, UI filters as needed |
| `create` | `(habit: Omit<Habit, 'id'>) => Promise<Habit>` | |
| `archive` | `(id: string) => Promise<void>` | Never deletes — see `feature-specifications.md` §6 edge cases |
| `toggleToday` | `(id: string) => Promise<void>` | Only ever affects today's entry frontmatter, never past days |
| `streakFor` | `(id: string) => Promise<number>` | Computed via `renderer/domain/streak.ts`, exposed here for convenience caching |

## `tasks`

| Method | Signature | Description |
|---|---|---|
| `list` | `(group?: 'today' \| 'upcoming' \| 'someday' \| 'done') => Promise<Task[]>` | |
| `create` | `(task: Omit<Task, 'id'>) => Promise<Task>` | |
| `toggle` | `(id: string) => Promise<void>` | |
| `resolveNudge` | `(id: string, action: 'done' \| 'moveToday' \| 'reflect', reflection?: string) => Promise<void>` | Powers the "Did you finish this?" flow |

## `audio`

| Method | Signature | Description |
|---|---|---|
| `startRecording` | `() => Promise<{ recordingId: string }>` | |
| `stopRecording` | `(recordingId: string) => Promise<AudioLog>` | Persists even if interrupted, per Failure Philosophy |
| `list` | `() => Promise<AudioLog[]>` | |
| `linkToEntry` | `(recordingId: string, date: string) => Promise<void>` | |

## `prompts`

| Method | Signature | Description |
|---|---|---|
| `today` | `() => Promise<Prompt>` | Rotation logic per `feature-specifications.md` §5 |
| `skip` | `() => Promise<void>` | Logs skip, does not reroll same-day |
| `history` | `() => Promise<PromptLog[]>` | |
| `selectManually` | `(promptId: string) => Promise<void>` | User override |

## `horizons`

| Method | Signature | Description |
|---|---|---|
| `listStories` | `(lifeArea?: string) => Promise<LifeStory[]>` | |
| `createStory` | `(story: Omit<LifeStory, 'id'>) => Promise<LifeStory>` | |
| `updateStatus` | `(id: string, status: LifeStory['status']) => Promise<void>` | Narrative states only, no percentage field exists to set |
| `linkEntry` | `(storyId: string, date: string) => Promise<void>` | |

## `chapters`

| Method | Signature | Description |
|---|---|---|
| `forMonth` | `(month: string) => Promise<ChapterSummary>` | Fully computed, no persisted store (`feature-specifications.md` §11) |

## `mood`

| Method | Signature | Description |
|---|---|---|
| `setToday` | `(mood: Mood) => Promise<void>` | Creates a stub entry if none exists yet |
| `trend` | `(range: DateRange) => Promise<{ date: string; mood: Mood }[]>` | |

## `vault`

| Method | Signature | Description |
|---|---|---|
| `getPath` | `() => Promise<string>` | |
| `setPath` | `(path: string) => Promise<Result<void, VaultPathError>>` | Refuses non-empty, non-Paroh folders without explicit confirmation |
| `exportZip` | `() => Promise<{ filePath: string }>` | |
| `importZip` | `(filePath: string) => Promise<Result<void, ImportError>>` | |

## `settings`

| Method | Signature | Description |
|---|---|---|
| `get` | `() => Promise<AppSettings>` | |
| `update` | `(patch: Partial<AppSettings>) => Promise<AppSettings>` | Each `aiFeatures` key updated independently, never a bulk "enable all" |

## `ai` (Phase 8+, stubbed until then)

| Method | Signature | Description |
|---|---|---|
| `isEnabled` | `(feature: string) => Promise<boolean>` | Per-feature check, per `security.md`'s consent model |
| `requestSummary` | `(feature: string, payload: unknown) => Promise<Result<string, AIError>>` | Routed through `AIProvider`; rejected entirely if the feature's consent flag is off — this is enforced main-process-side, not just hidden in the renderer |

---

## `notes` (Notepad)

| Method | Signature | Description |
|---|---|---|
| `list` | `() => Promise<Result<NoteListItem[]>>` | Every note, newest first, with its plain text for word search |
| `load` | `(id: string) => Promise<Result<Note>>` | Markdown plus the sidecar (original dictation, history, summary) |
| `create` | `(input?: NoteInput) => Promise<Result<Note>>` | |
| `save` | `(note: Note) => Promise<Result<Note>>` | Replaces the whole note; refused if it was deleted meanwhile |
| `remove` | `(id: string) => Promise<Result<void>>` | Deletes the note and its history |
| `onChanged` | `(listener) => Unsubscribe` | Another window (the quick note) changed a note |

## `localAi` (Writing AI: journal polish and Notepad tools)

| Method | Signature | Description |
|---|---|---|
| `status` | `(model?: string \| null) => Promise<LocalAiStatus>` | Switch state, whether Ollama answers, its chat models and the one in use |
| `run` | `(tool, input: NoteToolInput, style?, model?) => Promise<Result<NoteToolResult>>` | Refused unless `notepad-ai` is on; only the title and lines go to Ollama on loopback. `style` is a tone for `tone` or a `PolishStyle` (story, clear, warm, poetic, tidy) for `polish` |
| `cancel` | `() => Promise<void>` | Stops the tool that is running |
| `models` | `() => Promise<ModelsView>` | What Ollama has installed and the model each job (`chat`, `embed`, `quick`, `code`) will use |
| `setModel` | `(role: ModelRole, name: string \| null) => Promise<Result<void>>` | Picks a model for a job; `null` goes back to Automatic. Saved as `aiModels` in settings |
| `index.status` / `refresh` / `forget` | `() => Promise<IndexStatus>` … | The meaning index for Ask and By meaning; refused unless `ask-notes` is on. `index.onChanged` streams progress |
| `search` | `(query: string, limit?: number) => Promise<Result<MeaningHit[]>>` | Search by meaning over journal entries, notes and pages |
| `ask` | `(question: string, history: AskTurn[]) => Promise<Result<string>>` | Starts an answer and returns its id; sources, tokens and the end arrive on `onAsk` |
| `summariseWeek` | `() => Promise<Result<string>>` | The same, for the last seven days |
| `stop` | `(askId?: string) => Promise<void>` | Stops one answer, or all of them |
| `onAsk` | `(listener: (e: AskEvent) => void) => Unsubscribe` | `sources`, `token`, `done` and `error` events, each with its `askId` |
| `code.explain` / `code.fix` / `code.suggest` | `(code, language, …)` | Refused unless `code-help` is on. Explain streams on `onAsk`; Fix returns `{code, changes, model}`; Suggest returns the next lines (fill-in-the-middle) |
| `mindMap` | `(idea: string) => Promise<Result<MindTree>>` | Refused unless `board-ai` is on; a main idea with up to six branches |

`ai.voice` mirrors `ai.model` (status, download, remove, onChanged) for the Kokoro voice; download is refused unless `read-aloud` is on.

## `boards`

| Method | Signature | Description |
|---|---|---|
| `list` | `() => Promise<Result<BoardSummary[]>>` | Every board, newest first, with boxes for a thumbnail |
| `load` | `(id) => Promise<Result<Board>>` | |
| `create` | `(title: string) => Promise<Result<Board>>` | |
| `save` | `(board: Board) => Promise<Result<Board>>` | Checks every item (kinds, shapes, limits, pictures under `media/`) before writing |
| `remove` | `(id) => Promise<Result<void>>` | Pictures stay in `media/` |
| `exportFile` | `(title, kind: 'png' \| 'svg', data: string) => Promise<Result<{ path } \| null>>` | Desktop shows a save dialog; the phone writes to `exports/`. Refuses data that isn't really a PNG or an SVG. Null if cancelled |

## `pages`

| Method | Signature | Description |
|---|---|---|
| `list` | `() => Promise<Result<PageSummary[]>>` | Every page, trashed ones and templates included, with plain text, link targets and the databases it shows |
| `load` | `(id: string) => Promise<Result<Page>>` | Markdown body, frontmatter and version history |
| `create` | `(input?: PageInput) => Promise<Result<Page>>` | Added at the end of its parent's pages |
| `save` | `(page: Page) => Promise<Result<Page>>` | Title, body, cover, properties; keeps a version when due. Parent, order and trash are ignored here |
| `move` | `(id, parent: string \| null, index: number) => Promise<Result<Page>>` | Refuses to move a page inside itself |
| `setFavourite` | `(id, on: boolean) => Promise<Result<Page>>` | |
| `trash` / `restore` | `(id) => Promise<Result<void>>` | Trash takes the pages inside along; restore brings back those trashed with it |
| `remove` | `(id) => Promise<Result<void>>` | Only from the trash; deletes the page, its pages and their history |
| `duplicate` | `(id, asTemplate?: boolean) => Promise<Result<Page>>` | A copy, or a template made from the page |
| `restoreVersion` | `(id, at: string) => Promise<Result<Page>>` | Keeps the current text as a version first |
| `backlinks` | `(id) => Promise<Result<PageBacklink[]>>` | Pages, notes and journal entries that link here |

## `databases`

| Method | Signature | Description |
|---|---|---|
| `list` | `() => Promise<Result<DatabaseSummary[]>>` | Id, title, row count, last change |
| `load` | `(id) => Promise<Result<Database>>` | Properties, views and rows |
| `create` | `(title?: string) => Promise<Result<Database>>` | Starts with Status, Due, Priority and Tags and the four views |
| `save` | `(db: Database) => Promise<Result<Database>>` | Replaces the whole database after checking its limits |
| `remove` | `(id) => Promise<Result<void>>` | A page that showed it then says it can't be opened |

## `quickNote`

| Method | Signature | Description |
|---|---|---|
| `open` | `() => Promise<void>` | Opens the floating note window |
| `close` | `() => Promise<void>` | Closes the window it is called from |
| `status` | `() => Promise<{ shortcut: boolean }>` | Whether Ctrl+Alt+N could be claimed desktop-wide |

---

## Event Subscriptions (not request/response — see `architecture.md` §Internal Event Architecture)

| Method | Signature | Description |
|---|---|---|
| `events.subscribe` | `(eventName: DomainEvent, handler: (payload) => void) => Unsubscribe` | Renderer-side subscription to the main-process-originated event bus (e.g., `EntryUpdated` after an external file change is detected) |

---

## Versioning This Contract

Any change to a method's signature is a breaking change to this file and must be called out explicitly in `CHANGELOG.md` and, if it affects the renderer/main boundary in a way that could break a mid-flight operation, considered against `release-plan.md`'s "extra scrutiny" list.


## Phase 9 notes

`window.paroh.platform` is `'desktop'` or `'mobile'`. On the phone, `window.paroh` is built by `src/mobile-main/mobileApi.ts` with the same signatures: desktop-only methods (`vault.export`, `vault.import`, `settings.setReminder`, `settings.setAiFeature`, `ai.*` writes, and `audio.setTranscript` with text) resolve to `{ ok: false, error: 'This is in the desktop app for now.' }`, `vault.choose()` resolves to `null`, and `vault.onChanged` fires after the app returns to the foreground and finds changed files.


`ai.setApiKey(key | null)` stores or forgets the Anthropic key; `settings.get()` now also returns `hasApiKey` and `apiKeyEncrypted`, never the key. `ai.note.generate(month)` returns an `EditorsNoteDraft` (`{ month, text, model, entryCount }`) and is refused in main unless the `editors-note` switch is on and a key is stored; `ai.note.cancel()` stops it. `ai.note.save(draft)` writes `<vault>/chapters/YYYY-MM.md`; `ai.note.load(month)` / `ai.note.remove(month)` read and delete it. `ai.model.status()` / `download()` / `remove()` manage the speech model, with `ai.model.onChanged` for progress (`ai:modelChanged`); `download()` is refused unless the `transcription` switch is on. `audio.setTranscript(id, text)` stores on-device transcript text (an empty string removes it). The planned `ai.isEnabled` / `ai.requestSummary` pair below became these per-feature methods.

## Phase 6 notes

`settings.get()` returns `{ vaultPath, onboarded, aiFeatures, reminderTime?, version }`; `settings.setAiFeature(id, on)` only accepts ids in `src/shared/aiFeatures.ts`; `settings.setReminder("HH:MM" | null)`; `settings.completeOnboarding()`. `vault.choose()` now returns `{ status: 'switched' }` or `{ status: 'needs-confirm', sample }`, followed by `vault.confirmChoice()`. `vault.export()` / `vault.import()` show their own dialogs and report progress on `vault:exportProgress`. `vault.reveal()` opens the folder.

## Phase 5 notes

`chapters.month(month)` returns that month's full entries from disk; `ChapterSummary` is computed in the renderer. `horizons.list()` returns `{ areas, stories }`, `horizons.save(input, id?)` creates or updates (and moves the file if the area changed), `horizons.remove(id)` deletes, and `horizons.addArea(name)` creates an area folder. A story's `id` is `<area>/<slug>`.

## Phase 4 notes

Only `prompts.history()` exists over IPC; it returns `PromptLog[]` read from the index. Today's prompt, skipping and manual selection are computed in `renderer/domain/healingProgram.ts` and saved as `prompt_id` / `prompt_skipped` on today's entry through `entries.save`, so there is no separate prompt store.

## Phase 3 notes

`habits`, `tasks` and `audio` are implemented as typed in `src/shared/ipc-contract.ts` (that file wins if this one disagrees). Differences from the sketches above: `habits.setArchived(id, archived)` replaces `archive`, `habits.history()` returns completed habit ids per day (streaks are computed in `renderer/domain/streak.ts`), and recording is `audio.begin()` → `audio.append(id, chunk)` every second → `audio.finish(id, seconds)`, with `audio.read(id)` for playback and `audio.rename(id, title)`.

## `updates`

| Method | Returns | Notes |
|---|---|---|
| `status()` | `UpdateStatus` | `phase` is `unsupported` (with `reason`), `off`, `idle`, `checking`, `current`, `available` (version, plain-text notes, size), `downloading` (percent), `ready` or `error`, plus the running version and the installer kind (`deb`, `appimage`, `windows`) |
| `setEnabled(on)` | `UpdateStatus` | Saves `checkForUpdates` in settings; turning on checks at once and schedules the next checks |
| `check()` / `download()` / `install()` | `UpdateStatus` | Each is ignored outside the state it belongs to. `install()` installs and restarts Paroh |
| `onChanged(listener)` | unsubscribe | Every state change, including download progress |

On Android every call answers `unsupported`: the phone gets new versions from wherever Paroh was installed.
