import type { VaultFs } from '../../shared/fs/VaultFs';
import type { DemoStatus } from '../../shared/ipc-contract';
import { markdownToBlocks } from '../../shared/noteMarkdown';
import type { BoardItem } from '../../shared/types/Board';
import { err, ok, type Result } from '../../shared/types/Result';
import { readJsonFile, writeJsonFile } from '../vault/jsonFile';
import type { BoardStore } from './BoardStore';
import type { HabitStore } from './HabitStore';
import type { NoteStore } from './NoteStore';
import type { PageStore } from './PageStore';
import type { TaskStore } from './TaskStore';
import type { MoneyStore } from './MoneyStore';
import type { SpendingStore } from './SpendingStore';
import type { LoanStore } from './LoanStore';

const RECORD = '.paroh/demo.json';
export const DEMO_FOLDER = 'Paroh demo';

/** What the demo added, so switching it off removes exactly that and nothing of yours. */
interface DemoRecord {
  schema_version: 1;
  on: boolean;
  pages: string[];
  notes: string[];
  tasks: string[];
  habits: string[];
  boards: string[];
  money: string[];
  spending: string[];
  loans: string[];
}

export interface DemoStores {
  fs: VaultFs;
  pages: PageStore;
  notes: NoteStore;
  tasks: TaskStore;
  habits: HabitStore;
  boards: BoardStore;
  /** Optional so older callers (and tests) without a money tracker still work. */
  money?: MoneyStore;
  spending?: SpendingStore;
  loans?: LoanStore;
}

const empty = (): DemoRecord => ({ schema_version: 1, on: false, pages: [], notes: [], tasks: [], habits: [], boards: [], money: [], spending: [], loans: [] });

/**
 * A small demo that uses every part of Paroh: a page with a sub-page template, a note in a folder,
 * tasks, a habit and a board. It is added to a new, empty vault and can be switched off in Settings.
 * Switching it off moves the pages to the trash, removes the rest, and keeps any demo note you edited.
 */
export class DemoStore {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private s: DemoStores,
    private today: () => Date = () => new Date(),
  ) {}

  async status(): Promise<Result<DemoStatus>> {
    return attempt(async () => ({ on: (await this.read()).on }));
  }

  setOn(on: boolean): Promise<Result<DemoStatus>> {
    return this.queued(async () => {
      const record = await this.read();
      if (on) {
        if (!record.on) await this.addRecorded(record);
        return { on: true };
      }
      if (!record.on) return { on: false };
      const kept = await this.remove(record);
      await this.write({ ...empty(), notes: [], habits: record.habits });
      return { on: false, kept };
    });
  }

  /** Adds the demo the first time Paroh opens an empty vault. A vault that already has your writing is left alone. */
  seedIfNew(): Promise<Result<DemoStatus>> {
    return this.queued(async () => {
      const seen = await readJsonFile<Partial<DemoRecord> | null>(this.s.fs, RECORD, null);
      if (seen) return { on: seen.on === true };
      const [pages, notes, tasks] = await Promise.all([this.s.pages.list(), this.s.notes.list(), this.s.tasks.list()]);
      const fresh = pages.ok && !pages.value.length && notes.ok && !notes.value.length && tasks.ok && !tasks.value.length;
      if (!fresh) {
        await this.write(empty());
        return { on: false };
      }
      await this.addRecorded(empty());
      return { on: true };
    });
  }

  /** Adds the demo and records what it added, even when a step fails halfway, so switching it off can still clean up. */
  private async addRecorded(before: DemoRecord): Promise<void> {
    const record: DemoRecord = { ...empty(), on: true };
    try {
      await this.add(before, record);
    } finally {
      await this.write(record);
    }
  }

  private async add(before: DemoRecord, record: DemoRecord): Promise<void> {
    const { pages, notes, tasks, habits, boards } = this.s;

    const welcome = need(await pages.create({ title: 'Welcome to Paroh', tint: 'pages', coverLabel: 'Start here', properties: WELCOME_PROPERTIES, body: WELCOME_BODY }));
    record.pages.push(welcome.id);
    const weekly = need(await pages.create({ title: 'Weekly review', parent: welcome.id, tint: 'habits', template: true, properties: [{ name: 'Week of', type: 'date', value: isoDate(this.today()) }], body: WEEKLY_BODY }));
    record.pages.push(weekly.id);

    await notes.addFolder(DEMO_FOLDER);
    const note = need(await notes.create({ title: 'Class notes, the Paroh way', folder: DEMO_FOLDER, tags: ['demo'], blocks: markdownToBlocks(NOTE_BODY) }));
    record.notes.push(note.id);

    const day = this.today();
    const tomorrow = isoDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1));
    const sunday = isoDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + ((7 - day.getDay()) % 7)));
    for (const input of [
      { text: 'Take the five-minute tour on the Welcome to Paroh page', priority: 'high' as const },
      { text: 'Write a weekly review on Sunday', recurring: 'weekly' as const, dueDate: sunday, notes: 'Open Pages, then New page from template, then Weekly review.' },
      { text: 'Read one chapter', dueDate: tomorrow, priority: 'low' as const },
    ]) {
      record.tasks.push(need(await tasks.create(input)).id);
    }

    // A habit is archived when the demo goes away, so bring the same one back rather than add a second.
    const known = await habits.list();
    const old = known.ok ? known.value.find((h) => before.habits.includes(h.id)) : undefined;
    if (old) {
      if (old.archived) need(await habits.setArchived(old.id, false));
      record.habits.push(old.id);
    } else {
      record.habits.push(need(await habits.create({ name: 'Drink a glass of water', frequency: 'daily', color: 'ocean' })).id);
    }

    const board = need(await boards.create('Paroh demo board'));
    record.boards.push(board.id);
    need(await boards.save({ ...board, items: demoBoard() }));

    if (this.s.money) {
      const nextWeek = isoDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7));
      for (const input of [
        { kind: 'take' as const, person: 'Ravi', amount: 250, note: 'Lunch at the canteen', date: isoDate(day), dueDate: nextWeek },
        { kind: 'give' as const, person: 'Merel', amount: 600, note: 'Concert ticket', date: isoDate(day) },
      ]) {
        record.money.push(need(await this.s.money.create(input)).id);
      }
    }

    if (this.s.spending) {
      const yesterday = isoDate(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1));
      for (const input of [
        { date: isoDate(day), amount: 180, category: 'Food', note: 'Lunch and coffee', paidWith: 'UPI' as const },
        { date: yesterday, amount: 60, category: 'Travel', note: 'Bus to college', paidWith: 'Cash' as const },
        { date: yesterday, amount: 199, category: 'Subscriptions', note: 'Music app' },
      ]) {
        record.spending.push(need(await this.s.spending.create(input)).id);
      }
    }

    if (this.s.loans) {
      const firstEmi = isoDate(new Date(day.getFullYear(), day.getMonth() + 1, 5));
      const loan = need(
        await this.s.loans.create({
          name: 'Laptop loan (demo)',
          lender: 'Your bank',
          principal: 60000,
          charges: [{ label: 'Processing fee', amount: 1200 }],
          rate: 14,
          interestType: 'reducing',
          months: 12,
          startDate: isoDate(day),
          firstEmiDate: firstEmi,
        }),
      );
      record.loans.push(loan.id);
    }
  }

  /** Takes the demo away. Returns how many demo notes were kept because you had edited them. */
  private async remove(record: DemoRecord): Promise<number> {
    const { pages, notes, tasks, habits, boards } = this.s;
    // The sub-page goes to the trash with its parent.
    for (const id of record.pages) await pages.trash(id);
    let kept = 0;
    for (const id of record.notes) {
      const note = await notes.load(id);
      if (!note.ok) continue;
      if (Date.parse(note.value.updatedAt) - Date.parse(note.value.createdAt) > 2000) kept++;
      else await notes.remove(id);
    }
    const left = await notes.list();
    if (left.ok && !left.value.some((n) => n.folder === DEMO_FOLDER || n.folder?.startsWith(`${DEMO_FOLDER}/`))) await notes.removeFolder(DEMO_FOLDER);
    for (const id of record.tasks) await tasks.remove(id);
    for (const id of record.habits) await habits.setArchived(id, true);
    for (const id of record.boards) await boards.remove(id);
    for (const id of record.money) await this.s.money?.remove(id);
    for (const id of record.spending) await this.s.spending?.remove(id);
    for (const id of record.loans) await this.s.loans?.remove(id);
    return kept;
  }

  private async read(): Promise<DemoRecord> {
    const r = await readJsonFile<Partial<DemoRecord>>(this.s.fs, RECORD, {});
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    return { schema_version: 1, on: r.on === true, pages: list(r.pages), notes: list(r.notes), tasks: list(r.tasks), habits: list(r.habits), boards: list(r.boards), money: list(r.money), spending: list(r.spending), loans: list(r.loans) };
  }

  private write(record: DemoRecord): Promise<void> {
    return writeJsonFile(this.s.fs, RECORD, record);
  }

  private queued<T>(fn: () => Promise<T>): Promise<Result<T>> {
    const run = this.chain.then(() => attempt(fn));
    this.chain = run;
    return run;
  }
}

function need<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function attempt<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err((e as Error).message);
  }
}

// ----- What the demo holds -----

const WELCOME_PROPERTIES = [
  { name: 'Status', type: 'select' as const, value: 'In progress', options: ['Not started', 'In progress', 'Done'] },
  { name: 'Tags', type: 'tags' as const, value: ['demo', 'start here'] },
];

const WELCOME_BODY = `> [!tip]
> This is a demo. It uses every part of Paroh so you can see what is possible, then copy what you like. Switch it off in Settings and it tidies itself away.

## A tour in five minutes

- [x] Open this page
- [ ] Press **Ctrl K** and search for "tour"
- [ ] Write today's entry with **Write** in the dock
- [ ] Tick "Drink a glass of water" on **Habits**
- [ ] Record a few words with **Voice**
- [ ] Open the note "Class notes, the Paroh way" in the Notepad, in the folder "${DEMO_FOLDER}"
- [ ] Open the sub-page [[Weekly review]]. It is a template, so **New page from template** offers it

## What lives where

| Place | What it is for | Where the file is |
| --- | --- | --- |
| Today and Journal | One entry a day, with mood and tags | a folder for each month |
| Notepad | Quick notes, filed in folders | notes/ |
| Pages | Documents like this one | pages/ |
| Tasks | Your to-do list | Tasks.md |
| Habits | Things you repeat | Habits.md |
| Audio logs | Voice recordings | audio/ |

<div data-columns>
<div data-column>

### Write

Type / for blocks: headings, lists, callouts, toggles, tables, columns and maths. Drop in a photo, then crop it.

</div>
<div data-column>

### Link

Type [[ to link a page, a note or a day. Each page shows what links to it, so ideas find each other.

</div>
</div>

## Maths, when you need it

$$
e^{i\\pi} + 1 = 0
$$

<details>
<summary>Where is all of this kept?</summary>

Every page, note, task and habit is a plain Markdown file in your vault folder. Open it in any editor or sync it with any tool, and it stays readable without Paroh.

</details>

<details>
<summary>Want Boards, Planner and Library?</summary>

They are in Labs while they get their last polish. Switch them on in Settings, then open "Paroh demo board".

</details>`;

const WEEKLY_BODY = `<div data-columns>
<div data-column>

### Wins

- Finished the first chapter
- Walked every morning

</div>
<div data-column>

### Lessons

- Shorter lists get done
- Plan Sunday, not Monday

</div>
</div>

## Next week

- [ ] Pick three things that matter
- [ ] Block time for them on the calendar`;

const NOTE_BODY = `# Photosynthesis

Plants turn light, water and carbon dioxide into sugar and oxygen.

## Key ideas
- Happens in the chloroplasts
- Light reactions make the energy, the Calvin cycle makes the sugar
- Oxygen is the leftover

## To do
- [x] Read chapter 4
- [ ] Draw the cycle from memory
- [ ] Ask about C4 plants

> Tip: switch on line numbers with the list icon above, and drag this note onto a folder to move it.`;

/** The demo board: a heading, a mind map with branches on branches, a note, a checklist and a timer, inside a frame. */
function demoBoard(): BoardItem[] {
  // Web crypto, so the same code runs in the phone app.
  const id = () => globalThis.crypto.randomUUID();
  const node = (x: number, y: number, w: number, text: string, root = false): BoardItem => ({ id: id(), type: 'shape', shape: 'pill', x, y, w, h: root ? 58 : 46, fill: root ? 'ink' : 'none', stroke: 'ink', text, mind: true, bold: root || undefined });
  const link = (from: BoardItem, to: BoardItem): BoardItem => ({ id: id(), type: 'connector', from: { id: from.id, x: 0, y: 0 }, to: { id: to.id, x: 0, y: 0 }, style: 'curve', head: 'none', color: 'ink', x: 0, y: 0, w: 0, h: 0 });
  const root = node(380, 230, 190, 'Launch Paroh', true);
  const ubuntu = node(660, 170, 130, 'Ubuntu');
  const snap = node(860, 170, 150, 'Snap Store');
  const windows = node(660, 236, 130, 'Windows');
  const android = node(660, 302, 130, 'Android');
  const readme = node(100, 236, 190, 'Write the README');
  return [
    { id: id(), type: 'frame', x: -40, y: -40, w: 1110, h: 720, title: 'Plan a launch', color: '#e3d7f6' },
    { id: id(), type: 'text', x: 0, y: 0, w: 560, h: 60, color: 'ink', text: 'A board for thinking out loud', size: 40, serif: true },
    root,
    ubuntu,
    snap,
    windows,
    android,
    readme,
    link(root, ubuntu),
    link(ubuntu, snap),
    link(root, windows),
    link(root, android),
    link(root, readme),
    { id: id(), type: 'sticky', x: 0, y: 420, w: 220, h: 200, color: '#fde68a', text: 'Double-click empty paper to write. Pick a mind-map idea and press Tab for a branch, Enter for one beside it.', rotate: -1.2 },
    { id: id(), type: 'checklist', x: 290, y: 420, w: 260, h: 200, title: 'Before launch', color: '#c9ecd3', entries: [{ text: 'Test on a fresh laptop', done: true }, { text: 'Screenshots for the store', done: false }, { text: 'Tell friends', done: false }] },
    { id: id(), type: 'timer', x: 620, y: 440, w: 210, h: 72, seconds: 25 * 60 },
  ];
}
