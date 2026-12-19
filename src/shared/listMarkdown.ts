import { stringify } from 'yaml';
import type { Habit, HabitColor, HabitFrequency } from './types/Habit';
import { HABIT_COLORS } from './types/Habit';
import type { Priority, Recurrence, Task, TaskComment } from './types/Task';

/*
 * Tasks and habits as plain Markdown in the vault, so they read well in any editor.
 *
 * Tasks.md uses the checklist style that Obsidian's Tasks plugin also reads:
 *
 *   - [ ] Call the bank ⏫ 🔁 every week ➕ 2026-12-17 📅 2026-12-18 🆔 3f2a…
 *       - [x] Find the account number 🆔 9b1c…
 *       - [ ] Ask about the card fee 🆔 4d7e…
 *       - notes: Ask about the card fee
 *       - comment 2026-12-17T10:00:00.000Z c1: Called, waiting to hear back
 *
 * (Sub-lines are indented four spaces.) The indented checklist lines are the task's subtasks; other editors
 * show them as a nested checklist. A subtask typed by hand without an id gets one when Paroh saves.
 *
 * Habits.md is a list with the details under each habit. A task or habit written by hand, without an id,
 * gets one the next time Paroh saves the file.
 */

const PRIORITY_MARK: Record<Priority, string> = { high: '⏫', medium: '🔼', low: '🔽' };
const MARK_PRIORITY: Record<string, Priority> = { '🔺': 'high', '⏫': 'high', '🔼': 'medium', '🔽': 'low' };
const REPEAT_WORDS: Record<Recurrence, string> = { daily: 'every day', weekly: 'every week', weekdays: 'every weekday' };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DATE = '\\d{4}-\\d{2}-\\d{2}';

/** One line of a value: line breaks become spaces, so a field never spills into the next line's syntax. */
const oneLine = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
/** A multi-line value under a sub-bullet: later lines indented to sit under the first. */
const block = (s: string, indent: string) => s.trim().split('\n').join(`\n${indent}`);

function frontmatter(kind: string): string {
  return `---\n${stringify({ schema_version: 1, kind }).trimEnd()}\n---\n`;
}

// ---------------- tasks ----------------

export function serializeTasks(tasks: readonly Task[]): string {
  const lines = [frontmatter('tasks'), '# Tasks', '', '<!-- Paroh keeps this list. You can tick, add or edit tasks here too: one task per line. -->', ''];
  for (const t of tasks) {
    const fields = [
      t.priority ? PRIORITY_MARK[t.priority] : '',
      t.recurring ? `🔁 ${REPEAT_WORDS[t.recurring]}` : '',
      `➕ ${t.createdDate}`,
      t.dueDate ? `📅 ${t.dueDate}` : '',
      t.done && t.doneDate ? `✅ ${t.doneDate}` : '',
      `🆔 ${t.id}`,
    ].filter(Boolean);
    lines.push(`- [${t.done ? 'x' : ' '}] ${oneLine(t.text)} ${fields.join(' ')}`);
    for (const s of t.subtasks ?? []) lines.push(`    - [${s.done ? 'x' : ' '}] ${oneLine(s.text)} 🆔 ${s.id}`);
    if (t.notes) lines.push(`    - notes: ${block(t.notes, '      ')}`);
    if (t.carriedOverFrom) lines.push(`    - carried over from: ${t.carriedOverFrom}`);
    if (t.stallReflection) lines.push(`    - why it stalled: ${block(t.stallReflection, '      ')}`);
    for (const c of t.comments ?? []) lines.push(`    - comment ${c.at} ${c.id}: ${block(c.text, '      ')}`);
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

const TASK_RE = /^[-*+] \[([ xX])\] (.*)$/;
const SUB_RE = /^(?: {2,}|\t)[ \t]*[-*+] (.+)$/;
const MORE_RE = /^\s{4,}(\S.*)$/;
const CHECK_RE = /^\[([ xX])\] (.*)$/;
/** Paroh writes a multi-line value's later lines six spaces in, deeper than any sub-line. */
const CONTINUATION_INDENT = 6;

export function parseTasks(text: string, fallbackDate: string): Task[] {
  const tasks: Task[] = [];
  let current: Task | null = null;
  let lastKey: { set: (more: string) => void } | null = null;
  for (const raw of body(text).split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const top = TASK_RE.exec(line);
    if (top) {
      current = taskLine(top[1] !== ' ', top[2], fallbackDate, tasks);
      tasks.push(current);
      lastKey = null;
      continue;
    }
    if (!current) continue;
    // A deep line under a multi-line value belongs to it, even if it starts with "- ".
    if (lastKey && line.trim() && indentOf(line) >= CONTINUATION_INDENT) {
      lastKey.set(line.trim());
      continue;
    }
    const sub = SUB_RE.exec(line);
    if (sub) {
      const check = CHECK_RE.exec(sub[1]);
      if (check) addSubtask(current, check[1] !== ' ', check[2]);
      lastKey = check ? null : subField(current, sub[1]);
      continue;
    }
    const more = MORE_RE.exec(line);
    if (more && lastKey) lastKey.set(more[1]);
    else if (!line.trim()) continue;
    else {
      current = null;
      lastKey = null;
    }
  }
  return tasks;
}

function taskLine(done: boolean, rest: string, fallbackDate: string, earlier: Task[]): Task {
  let text = rest;
  const take = (re: RegExp): string | undefined => {
    const m = re.exec(text);
    if (!m) return undefined;
    text = text.slice(0, m.index) + text.slice(m.index + m[0].length);
    return m[1] ?? m[0];
  };
  const id = take(/\s*🆔\s*([\w-]+)/u);
  const doneDate = take(new RegExp(`\\s*✅\\s*(${DATE})`, 'u'));
  const due = take(new RegExp(`\\s*📅\\s*(${DATE})`, 'u'));
  const created = take(new RegExp(`\\s*➕\\s*(${DATE})`, 'u'));
  const repeat = take(/\s*🔁\s*(every (?:day|weekday|week))/u);
  const mark = take(/\s*(🔺|⏫|🔼|🔽)/u);
  const clean = text.trim();
  const task: Task = { id: id ?? handId(clean, earlier), text: clean, createdDate: created ?? fallbackDate, done };
  if (due) task.dueDate = due;
  if (done) task.doneDate = doneDate ?? fallbackDate;
  const rec = (Object.keys(REPEAT_WORDS) as Recurrence[]).find((k) => REPEAT_WORDS[k] === repeat);
  if (rec) task.recurring = rec;
  if (mark) task.priority = MARK_PRIORITY[mark];
  return task;
}

function addSubtask(task: Task, done: boolean, rest: string): void {
  const m = /^(.*?)\s*🆔\s*([\w-]+)\s*$/u.exec(rest);
  const text = (m ? m[1] : rest).trim();
  if (!text) return;
  const list = (task.subtasks ??= []);
  const base = m?.[2] ?? `md-${hash(`${task.id}:${list.length}:${text}`)}`;
  // Two lines with the same id (a copied line) would tick together, so the later one gets its own.
  let id = base;
  for (let n = 2; list.some((s) => s.id === id); n++) id = `${base}-${n}`;
  list.push({ id, text, done });
}

/** Leading spaces, with a tab counted as four. */
function indentOf(line: string): number {
  const lead = /^[ \t]*/.exec(line)![0];
  return lead.replace(/\t/g, '    ').length;
}

function subField(task: Task, line: string): { set: (more: string) => void } | null {
  let m = /^notes:\s?(.*)$/.exec(line);
  if (m) {
    task.notes = m[1];
    return { set: (more) => (task.notes = `${task.notes}\n${more}`) };
  }
  m = new RegExp(`^carried over from:\\s*(${DATE})$`).exec(line);
  if (m) {
    task.carriedOverFrom = m[1];
    return null;
  }
  m = /^why it stalled:\s?(.*)$/.exec(line);
  if (m) {
    task.stallReflection = m[1];
    return { set: (more) => (task.stallReflection = `${task.stallReflection}\n${more}`) };
  }
  m = /^comment (\S+) ([\w-]+):\s?(.*)$/.exec(line);
  if (m) {
    const c: TaskComment = { id: m[2], at: m[1], text: m[3] };
    task.comments = [...(task.comments ?? []), c];
    return { set: (more) => (c.text = `${c.text}\n${more}`) };
  }
  return null;
}

// ---------------- habits ----------------

export function serializeHabits(habits: readonly Habit[]): string {
  const lines = [frontmatter('habits'), '# Habits', '', '<!-- Paroh keeps this list. Each day you tick a habit is saved in that day’s journal entry. -->', ''];
  for (const h of habits) {
    lines.push(`- ${oneLine(h.name)} 🆔 ${h.id}`);
    lines.push(`    - repeats: ${repeatWords(h.frequency, h.customDays)}`);
    lines.push(`    - since: ${h.createdAt}`);
    if (h.color) lines.push(`    - colour: ${h.color}`);
    if (h.archived) lines.push('    - archived: yes');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function repeatWords(f: HabitFrequency, days: number[] | undefined): string {
  if (f === 'daily') return 'every day';
  if (f === 'weekdays') return 'weekdays';
  return `on ${(days ?? []).map((d) => DAY_NAMES[d]).join(', ')}`;
}

export function parseHabits(text: string, fallbackDate: string): Habit[] {
  const habits: Habit[] = [];
  let current: Habit | null = null;
  for (const raw of body(text).split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const top = /^[-*+] (?!\[)(.+)$/.exec(line);
    if (top) {
      const m = /^(.*?)\s*🆔\s*([\w-]+)\s*$/u.exec(top[1]);
      const name = (m ? m[1] : top[1]).trim();
      if (!name) continue;
      current = { id: m?.[2] ?? slug(name, habits), name, frequency: 'daily', createdAt: fallbackDate, archived: false };
      habits.push(current);
      continue;
    }
    const sub = SUB_RE.exec(line);
    if (!current || !sub) continue;
    const [key, ...rest] = sub[1].split(':');
    const value = rest.join(':').trim();
    switch (key.trim().toLowerCase()) {
      case 'repeats': {
        if (/^weekdays?$/i.test(value)) current.frequency = 'weekdays';
        else if (/^on\b/i.test(value)) {
          const days = value
            .slice(2)
            .split(/[,\s]+/)
            .map((d) => DAY_NAMES.findIndex((n) => n.toLowerCase() === d.slice(0, 3).toLowerCase()))
            .filter((d) => d >= 0);
          if (days.length) {
            current.frequency = 'custom';
            current.customDays = [...new Set(days)].sort();
          }
        } else current.frequency = 'daily';
        break;
      }
      case 'since':
        if (new RegExp(`^${DATE}$`).test(value)) current.createdAt = value;
        break;
      case 'colour':
      case 'color':
        if (HABIT_COLORS.includes(value as HabitColor)) current.color = value as HabitColor;
        break;
      case 'archived':
        current.archived = /^(yes|true)$/i.test(value);
        break;
    }
  }
  return habits;
}

// ---------------- shared ----------------

/** The text after the frontmatter, if there is any; a file without one is read whole. */
function body(text: string): string {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

/** A stable id for a task typed by hand: the same text in the same place gets the same id until Paroh saves one. */
function handId(text: string, earlier: Task[]): string {
  return `md-${hash(`${earlier.length}:${text}`)}`;
}

function hash(s: string): string {
  let h = 0;
  for (const ch of s) h = (Math.imul(h, 31) + ch.codePointAt(0)!) | 0;
  return (h >>> 0).toString(36);
}

function slug(name: string, earlier: Habit[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'habit';
  const taken = new Set(earlier.map((h) => h.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}
