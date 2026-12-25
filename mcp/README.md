# Paroh connector for Claude

This folder is a small **MCP server** (Model Context Protocol, the way Claude apps talk to local tools). It lets Claude on your laptop search and read your Paroh vault, like an Obsidian connector does, so you don't paste pages into the chat.

It saves tokens because Claude doesn't read the whole vault. It asks for a short overview, searches, gets back a few matches with a two-line snippet each, and opens in full only the one or two pages it needs.

- **Works with:** Claude Code (the terminal app) and the Claude desktop app for Ubuntu (beta), on the same computer as your vault. The cloud chat on claude.ai or a phone can't reach files on your laptop.
- **Needs:** Node 18 or newer (`node --version`). No `npm install`: the connector has no dependencies.
- **Reads:** journal entries, notes, pages, `Tasks.md` and `Habits.md`.
- **Never reads:** `Money.md`, `Spending.md`, `Loans.md`, audio, photos and videos, boards, databases, trashed pages, page templates and Paroh's own `.paroh/` folder (history, trash, search index).
- **Writes:** nothing, unless you switch writing on (below).
- **Network:** none. It only reads files and answers Claude. What Claude reads becomes part of your chat with Claude, like anything you paste.

## 1. Try it in the terminal

```bash
cd ~/code/Paroh
git pull
node mcp/paroh-mcp.mjs --check
```

It prints what Claude sees first: how many entries, notes and pages, your latest entries, folders, tags and open tasks. It finds the vault by itself (the folder chosen in Paroh's settings, otherwise `~/Paroh`). For another folder add `--vault /path/to/folder`.

## 2a. Claude Code

Add it once for every folder you open Claude Code in:

```bash
claude mcp add --transport stdio --scope user paroh -- node ~/code/Paroh/mcp/paroh-mcp.mjs
claude mcp list          # paroh should show as connected
```

Inside Claude Code, `/mcp` shows it too. Then just ask, for example: "Use Paroh: what did I write about exams this month?"

To remove it: `claude mcp remove paroh --scope user`.

## 2b. Claude desktop app (Ubuntu beta)

The desktop app installs local servers as **extensions** (`.mcpb` files).

1. Build the extension file:
   ```bash
   cd ~/code/Paroh
   npm run mcp:pack        # writes dist/paroh.mcpb (uses npx @anthropic-ai/mcpb the first time)
   ```
2. In Claude: **Settings → Desktop app**, click **Manage** next to Extensions, then **Advanced settings → Install Extension…** and pick `dist/paroh.mcpb`. (Menu names can move between versions; look for Extensions.)
3. Check the vault folder it shows (`~/Paroh` by default). Leave **Let Claude add notes, journal text and tasks** off for now.
4. In a new chat, the Paroh tools appear under the tools menu. Ask: "Look in Paroh: what have I been worried about lately?"

After you `git pull` a newer connector, run `npm run mcp:pack` again and reinstall the file.

## 3. Letting Claude write (optional)

Off by default. When you switch it on, Claude gets three more tools and nothing else:

| Tool | What it does |
|---|---|
| `paroh_create_note` | Makes a **new** note, tagged `from-claude`, every line marked `✦` (Paroh shows those lines as AI-written). |
| `paroh_append_journal` | Adds text at the **end** of a day's entry under a `✦ From Claude` heading. Starts the entry if the day has none. |
| `paroh_add_task` | Adds one open task to `Tasks.md`, starting with `✦`. |

It can't edit or delete anything you wrote. Writes are atomic (a temporary file, then a rename, like Paroh's own saves), and if Paroh saves the same file at that moment the connector writes again on top of Paroh's version, so your words are kept.

- Claude Code: `claude mcp remove paroh --scope user`, then add it again with `--allow-write` at the end of the command.
- Desktop app: switch on **Let Claude add notes, journal text and tasks** in the extension's settings.

Tip: close a journal entry in Paroh before asking Claude to add to it, so you see the new text when you open it again.

## Getting the most from it

- **Write an "About me" note or page.** Who you are, what you're working on, how you like answers. The overview hands it to Claude at the start of every chat, so Claude knows you without you repeating yourself.
- **Say "use Paroh"** or "look in my journal" so Claude reaches for the tools.
- **Use folders and tags.** Claude can search inside one folder or tag, which keeps results small.

## The tools

| Tool | Returns |
|---|---|
| `paroh_overview` | Counts, latest 7 journal entries, folders, tags, open tasks, your About me page |
| `paroh_search` | Up to 8 best matches (25 at most) with a short snippet and a path. Filters: kind, folder, tag, from, to |
| `paroh_read` | One document by path, or a journal day by date, in parts of 12,000 characters |
| `paroh_list` | Entries, notes or pages, newest first, with a one-line preview |
| `paroh_tasks` | Open, done or all tasks, with due dates and priority |

## How it's built

- `paroh-mcp.mjs`: the MCP part. Reads one JSON-RPC message per line from stdin, answers on stdout, logs to stderr. `createServer()` is kept apart so tests can call it directly.
- `vault.mjs`: finding the vault, reading entries, notes, pages and tasks, search, and the three careful writes.
- `frontmatter.mjs`: a small reader for the YAML at the top of each file (only top-level keys; it never writes YAML).
- `manifest.json`: the description the desktop app reads to install the extension.
- Tests: `tests/mcp/parohMcp.test.ts` writes files with Paroh's own serializers, then checks the connector reads them and that Paroh reads back what the connector writes. Run `npx vitest run tests/mcp`.
