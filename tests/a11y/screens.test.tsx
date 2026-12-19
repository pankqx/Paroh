import type { UpdateStatus } from '../../src/shared/updates';
import axe from 'axe-core';
import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { ParohApi, UbuntuCalendarStatus } from '../../src/shared/ipc-contract';
import { CanvasPage } from '../../src/renderer/features/canvas/CanvasPage';
import { MetadataRail } from '../../src/renderer/features/editor/MetadataRail';
import { Sidebar } from '../../src/renderer/app/Sidebar';
import { AllEntriesPage } from '../../src/renderer/features/all-entries/AllEntriesPage';
import { CalendarPage } from '../../src/renderer/features/calendar/CalendarPage';
import { TimelinePage } from '../../src/renderer/features/timeline/TimelinePage';
import type { EntrySummary } from '../../src/shared/types/Entry';
import type { Habit } from '../../src/shared/types/Habit';
import type { Task } from '../../src/shared/types/Task';
import type { MoneyEntry } from '../../src/shared/types/Money';
import type { SpendEntry } from '../../src/shared/types/Spending';
import type { Loan } from '../../src/shared/types/Loan';
import { RecorderProvider } from '../../src/renderer/app/RecorderContext';
import { HabitsPage } from '../../src/renderer/features/habits/HabitsPage';
import { BoardEditor } from '../../src/renderer/features/boards/BoardEditor';
import { BoardLibraryPanel } from '../../src/renderer/features/boards/BoardLibraryPanel';
import { BoardSelectionBar } from '../../src/renderer/features/boards/BoardSelectionBar';
import { BoardsPage } from '../../src/renderer/features/boards/BoardsPage';
import type { Board } from '../../src/shared/types/Board';
import type { PlannerData } from '../../src/shared/types/Planner';
import { PlannerPage } from '../../src/renderer/features/planner/PlannerPage';
import { TaskDetail } from '../../src/renderer/features/todo/TaskDetail';
import { SubtaskList } from '../../src/renderer/features/todo/Subtasks';
import type { SubtaskChange } from '../../src/shared/ipc-contract';
import { TodoPage } from '../../src/renderer/features/todo/TodoPage';
import { MoneyPage } from '../../src/renderer/features/money/MoneyPage';
import { DailyWordsCard } from '../../src/renderer/features/home/DailyWordsCard';
import { AudioLogsPage } from '../../src/renderer/features/audio-logs/AudioLogsPage';
import { ChaptersPage } from '../../src/renderer/features/chapters/ChaptersPage';
import { HorizonsPage } from '../../src/renderer/features/horizons/HorizonsPage';
import { LookBackSwitch } from '../../src/renderer/features/lookback/LookBackSwitch';
import { LifeStoryEditor } from '../../src/renderer/features/horizons/LifeStoryEditor';
import type { LifeStory } from '../../src/shared/types/LifeStory';
import { SettingsPage } from '../../src/renderer/features/settings/SettingsPage';
import { OnboardingPage } from '../../src/renderer/features/onboarding/OnboardingPage';
import { HealingPromptsPage } from '../../src/renderer/features/healing/HealingPromptsPage';
import { NotepadPage } from '../../src/renderer/features/notepad/NotepadPage';
import { LayoutToggles } from '../../src/renderer/app/LayoutToggles';
import { NoteBoard } from '../../src/renderer/features/notepad/NoteBoard';
import { NoteGraph } from '../../src/renderer/features/notepad/NoteGraph';
import { NoteFiles } from '../../src/renderer/features/notepad/NoteFiles';
import { NotePreview } from '../../src/renderer/features/notepad/NotePreview';
import { newBlock } from '../../src/shared/noteBlocks';
import type { Note } from '../../src/shared/types/Note';
import type { Page, PageSummary } from '../../src/shared/types/Page';
import type { Database } from '../../src/shared/types/Database';
import { PagesPage } from '../../src/renderer/features/pages/PagesPage';
import { DatabaseView } from '../../src/renderer/features/pages/database/DatabaseView';
import { TopBar } from '../../src/renderer/app/TopBar';
import { RoomSettings } from '../../src/renderer/app/RoomSettings';
import { CameraDialog } from '../../src/renderer/components/CameraDialog';
import { CommandPalette } from '../../src/renderer/app/CommandPalette';
import { Dock } from '../../src/renderer/app/Dock';
import { SectionTabs } from '../../src/renderer/app/SectionTabs';
import { AppFooter } from '../../src/renderer/app/AppFooter';
import { Editor } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { AskPanel } from '../../src/renderer/features/ask/AskPanel';
import { UpdatePill } from '../../src/renderer/app/UpdatePill';
import { UpdatesPanel } from '../../src/renderer/features/settings/UpdatesPanel';
import { UpdateReadyCard } from '../../src/renderer/app/UpdateReadyCard';
import { LibraryPage } from '../../src/renderer/features/library/LibraryPage';
import { ReadAloudCard, readVoiceSettings } from '../../src/renderer/features/notepad/SideCards';
import { CodeHelpBar } from '../../src/renderer/features/pages/CodeHelpBar';
import { TodayPanel } from '../../src/renderer/features/today/TodayPanel';
import { TopBarSetting } from '../../src/renderer/features/settings/TopBarSetting';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const plannerData: PlannerData = {
  events: [
    { id: 'e1', title: 'Dentist', start: '2026-10-05', time: '10:00', area: 'health' },
    { id: 'e2', title: 'Hills trip', start: '2026-10-12', end: '2026-10-15', area: 'travel', milestone: true },
  ],
  goals: [
    { id: 'g1', period: '2026-10', text: 'Read two books', area: 'learning', progress: 50 },
    { id: 'g2', period: '2026', text: 'Run a 10k', area: 'health', progress: 30 },
  ],
};
const habits: Habit[] = [{ id: 'walk', name: 'Walk outside', frequency: 'daily', createdAt: '2026-09-01', archived: false }];
const tasks: Task[] = [
  { id: 't1', text: 'Call mom', createdDate: '2026-09-30', dueDate: '2026-09-30', done: false },
  {
    id: 't2',
    text: 'Finish chapter 3',
    createdDate: '2026-10-02',
    dueDate: '2026-10-02',
    done: false,
    recurring: 'daily',
    subtasks: [
      { id: 's1', text: 'Outline the scenes', done: true },
      { id: 's2', text: 'Write the ending', done: false },
    ],
  },
];
const moneyEntries: MoneyEntry[] = [
  { id: 'm1', kind: 'take', person: 'Ravi', amount: 250, note: 'Lunch', date: '2026-10-01', dueDate: '2026-10-05', settled: false },
  { id: 'm2', kind: 'give', person: 'Merel', amount: 600, date: '2026-09-28', settled: false },
  { id: 'm3', kind: 'take', person: 'Ravi', amount: 90, date: '2026-09-20', settled: true, settledDate: '2026-09-25' },
];
const spendEntries: SpendEntry[] = [
  { id: 's1', date: '2026-10-02', amount: 180, category: 'Food', note: 'Lunch', paidWith: 'UPI' },
  { id: 's2', date: '2026-10-01', amount: 60, category: 'Travel' },
  { id: 's3', date: '2026-09-12', amount: 499, category: 'Books' },
];
const loans: Loan[] = [
  {
    id: 'l1',
    name: 'Bike loan',
    lender: 'HDFC Bank',
    principal: 100000,
    charges: [{ label: 'Processing fee', amount: 1180 }],
    rate: 12,
    interestType: 'reducing',
    months: 12,
    startDate: '2026-08-01',
    firstEmiDate: '2026-09-05',
    closed: false,
    payments: [{ id: 'p1', date: '2026-09-05', amount: 8884.88 }],
  },
];
let aiFeatures: Record<string, boolean> = {};
let updateStatus: UpdateStatus = { phase: 'off', current: '0.1.0', installer: 'deb', auto: true };
const sampleNote: Note = {
  schema_version: 1,
  id: '2026-12-09-214100-abcd',
  title: 'Plan for Friday',
  blocks: [
    { id: 'a', type: 'p', text: 'Finish the Paroh demo before the review.' },
    { id: 'b', type: 'ol', text: 'Test the .deb on Ubuntu 22.04 and 24.04' },
    { id: 'c', type: 'todo', text: 'Book the lab for Friday', checked: false },
    { id: 'd', type: 'p', text: 'Cleaned up by the model', ai: true },
    { id: 'e', type: 'media', text: 'The whiteboard after the meeting', src: 'media/notes/2026-12-09-214100-abcd/board.jpg' },
    { id: 'f', type: 'media', text: '', src: 'media/notes/2026-12-09-214100-abcd/demo.webm' },
  ],
  tags: ['paroh', 'review'],
  pinned: true,
  archived: false,
  createdAt: '2026-12-09T16:11:00.000Z',
  updatedAt: '2026-12-09T16:12:00.000Z',
  spokenSeconds: 42,
  original: [{ id: 'o', type: 'p', text: 'um finish the paroh demo' }],
  history: [{ at: '2026-12-09T16:12:00.000Z', label: 'Before: Clean up dictation', title: '', blocks: [{ id: 'h', type: 'p', text: 'um' }] }],
};
let noNotes = false;
const samplePage: Page = {
  schema_version: 1,
  id: 'p1',
  title: 'Semester project',
  parent: null,
  order: 0,
  favourite: true,
  tint: 'pages',
  cover: null,
  coverLabel: 'Semester 3',
  properties: [
    { name: 'Status', type: 'select', value: 'In progress', options: ['Not started', 'In progress', 'Done'] },
    { name: 'Due', type: 'date', value: '2026-12-18' },
    { name: 'Tags', type: 'tags', value: ['mca', 'paroh'] },
  ],
  template: false,
  trashedAt: null,
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  body: '> [!tip]\n> Demo on **Friday**.\n\n## Plan\n\n- [ ] Test on Ubuntu\n\n<details open>\n<summary>Research notes</summary>\n\nSee [[Offline sync]]. Throughput $n / t$.\n\n</details>\n\n<div data-database="db-1"></div>',
  history: [{ at: '2026-12-11T18:12:00.000Z', title: 'Semester project', body: 'older' }],
};
const pageSummary = (p: Page, extra: Partial<PageSummary> = {}): PageSummary => ({ id: p.id, title: p.title, parent: p.parent, order: p.order, favourite: p.favourite, tint: p.tint, template: p.template, trashedAt: p.trashedAt, createdAt: p.createdAt, updatedAt: p.updatedAt, links: ['offline sync'], databases: ['db-1'], text: '', ...extra });
const pageList: PageSummary[] = [pageSummary(samplePage), pageSummary({ ...samplePage, id: 'p2', title: 'Research', parent: 'p1', favourite: false, tint: 'library' }), pageSummary({ ...samplePage, id: 'p3', title: 'Old idea', trashedAt: '2026-12-11T10:00:00.000Z' })];
const sampleDb: Database = {
  schema_version: 1,
  id: 'db-1',
  title: 'Tasks',
  properties: [
    { id: 'status', name: 'Status', type: 'select', options: [{ id: 'todo', name: 'To do', tint: 'library' }, { id: 'done', name: 'Done', tint: 'habits' }] },
    { id: 'due', name: 'Due', type: 'date' },
    { id: 'tags', name: 'Tags', type: 'multi', options: [] },
  ],
  rows: [
    { id: 'r1', title: 'Write the demo script', values: { status: 'todo', due: '2026-12-16' }, notes: '', createdAt: '', updatedAt: '' },
    { id: 'r2', title: 'Pick the theme', values: { status: 'done' }, notes: '', createdAt: '', updatedAt: '' },
  ],
  views: [
    { id: 'board', name: 'Board', type: 'board', groupBy: 'status' },
    { id: 'table', name: 'Table', type: 'table' },
    { id: 'calendar', name: 'Calendar', type: 'calendar', dateProp: 'due' },
    { id: 'gallery', name: 'Gallery', type: 'gallery' },
  ],
  createdAt: '',
  updatedAt: '',
};
const notesList = () =>
  noNotes
    ? []
    : [
        { id: sampleNote.id, title: sampleNote.title, text: 'Finish the Paroh demo', tags: sampleNote.tags, pinned: true, archived: false, createdAt: sampleNote.createdAt, updatedAt: sampleNote.updatedAt, spokenSeconds: 42, words: 20 },
        { id: '2026-12-08-100000-wxyz', title: '', text: 'Coffee beans, oats, curd', tags: [], pinned: false, archived: false, createdAt: '2026-12-08T10:00:00.000Z', updatedAt: '2026-12-08T10:00:00.000Z', spokenSeconds: 0, words: 4 },
      ];
const story: LifeStory = { id: 'health/run-a-5k', schema_version: 1, title: 'Run a 5k', life_area: 'health', status: 'in-motion', created: '2026-06-01', when: '2027-Q2', linked_entries: ['2026-10-01'], why: 'To feel strong.' };
let calStatus: UbuntuCalendarStatus = { connected: false, command: null, feed: '/home/me/Paroh/.paroh/calendar/paroh.ics' };
window.paroh = {
  platform: 'desktop',
  entries: {
    save: async (e) => ({ ok: true, value: e }),
    load: async () => ({ ok: true, value: null }),
    delete: async () => ({ ok: true, value: undefined }),
    list: async () => ({ ok: true, value: [] }),
    backlinks: async () => ({ ok: true, value: [] }),
    resolveLink: async () => ({ ok: true, value: null }),
  },
  search: { query: async () => ({ ok: true, value: [] }), tags: async () => ({ ok: true, value: [] }), rebuildIndex: async () => ({ ok: true, value: undefined }) },
  demo: {
    status: async () => ({ ok: true, value: { on: false } }),
    setOn: async (on: boolean) => ({ ok: true, value: { on } }),
  },
  habits: {
    list: async () => ({ ok: true, value: habits }),
    create: async () => ({ ok: true, value: habits[0] }),
    update: async () => ({ ok: true, value: habits[0] }),
    setArchived: async () => ({ ok: true, value: habits[0] }),
    toggleToday: async () => ({ ok: true, value: [] }),
    history: async () => ({ ok: true, value: [{ date: '2026-10-01', habits: ['walk'] }] }),
  },
  tasks: {
    list: async () => ({ ok: true, value: tasks }),
    create: async () => ({ ok: true, value: tasks[0] }),
    update: async () => ({ ok: true, value: tasks[0] }),
    toggle: async () => ({ ok: true, value: tasks[0] }),
    resolveNudge: async () => ({ ok: true, value: tasks[0] }),
    remove: async () => ({ ok: true, value: undefined }),
    comment: async () => ({ ok: true, value: tasks[0] }),
    uncomment: async () => ({ ok: true, value: tasks[0] }),
    subtask: async () => ({ ok: true, value: tasks[1] }),
  },
  money: {
    list: async () => ({ ok: true, value: moneyEntries }),
    create: async () => ({ ok: true, value: moneyEntries[0] }),
    update: async () => ({ ok: true, value: moneyEntries[0] }),
    toggle: async () => ({ ok: true, value: moneyEntries[0] }),
    remove: async () => ({ ok: true, value: undefined }),
  },
  spending: {
    list: async () => ({ ok: true, value: { entries: spendEntries, budget: 5000 } }),
    create: async () => ({ ok: true, value: spendEntries[0] }),
    update: async () => ({ ok: true, value: spendEntries[0] }),
    remove: async () => ({ ok: true, value: undefined }),
    setBudget: async () => ({ ok: true, value: { entries: spendEntries, budget: 5000 } }),
  },
  loans: {
    list: async () => ({ ok: true, value: loans }),
    create: async () => ({ ok: true, value: loans[0] }),
    update: async () => ({ ok: true, value: loans[0] }),
    remove: async () => ({ ok: true, value: undefined }),
    setClosed: async () => ({ ok: true, value: loans[0] }),
    addPayment: async () => ({ ok: true, value: loans[0] }),
    removePayment: async () => ({ ok: true, value: loans[0] }),
  },
  audio: {
    begin: async () => ({ ok: true, value: { id: 'x' } }),
    append: async () => ({ ok: true, value: undefined }),
    finish: async () => ({ ok: false, error: 'unused' }),
    list: async () => ({
      ok: true,
      value: [
        { id: '2026-10-01-090000', filePath: 'audio/2026-10-01-090000.webm', title: 'Morning', createdAt: '2026-10-01T09:00:00Z', durationSeconds: 65, linkedEntryDate: '2026-10-01', transcript: 'Walked to the station and thought about Sunday.' },
        { id: '2026-10-01-200000', filePath: 'audio/2026-10-01-200000.webm', title: 'Evening', createdAt: '2026-10-01T20:00:00Z', durationSeconds: 30, linkedEntryDate: '2026-10-01' },
      ],
    }),
    read: async () => ({ ok: true, value: new Uint8Array() }),
    rename: async () => ({ ok: true, value: undefined }),
    setTranscript: async () => ({ ok: false, error: 'unused' }),
    remove: async () => ({ ok: true, value: undefined }),
    restore: async () => ({ ok: false, error: 'unused' }),
  },
  media: { save: async () => ({ ok: true, value: { path: 'media/2026-10/x.jpg' } }), read: async () => ({ ok: true, value: new Uint8Array() }) },
  prompts: { history: async () => ({ ok: true, value: [{ prompt_id: 'noticing-001', date: '2026-10-01', outcome: 'answered' }] }) },
  chapters: {
    month: async () => ({
      ok: true,
      value: [
        { schema_version: 1, date: '2026-10-01', title: 'A quiet morning', mood: 'ok', tags: [], visibility: 'private', body: 'Coffee and pigeons. Coffee again.' },
        { schema_version: 1, date: '2026-10-02', title: '', mood: 'good', tags: [], visibility: 'private', body: '' },
      ],
    }),
  },
  planner: {
    list: async () => ({ ok: true, value: plannerData }),
    saveEvent: async () => ({ ok: false, error: 'none' }),
    removeEvent: async () => ({ ok: true, value: undefined }),
    saveGoal: async () => ({ ok: false, error: 'none' }),
    removeGoal: async () => ({ ok: true, value: undefined }),
  },
  boards: {
    list: async () => ({ ok: true, value: [] }),
    load: async () => ({ ok: false, error: 'none' }),
    create: async () => ({ ok: false, error: 'none' }),
    save: async () => ({ ok: false, error: 'none' }),
    remove: async () => ({ ok: true, value: undefined }),
    exportFile: async () => ({ ok: true, value: null }),
  },
  horizons: {
    list: async () => ({ ok: true, value: { areas: ['career', 'health'], stories: [story] } }),
    save: async () => ({ ok: true, value: story }),
    remove: async () => ({ ok: true, value: undefined }),
    addArea: async () => ({ ok: true, value: 'x' }),
  },
  settings: {
    get: async () => ({ vaultPath: '/home/me/Paroh', onboarded: true, aiFeatures, reminderTime: '21:00', version: '0.1.0', hasApiKey: false, apiKeyEncrypted: true, trayIcon: true }),
    setAiFeature: async () => ({ ok: true, value: undefined }),
    setReminder: async () => ({ ok: true, value: undefined }),
    completeOnboarding: async () => {},
  },
  updates: {
    status: async () => updateStatus,
    setEnabled: async () => updateStatus,
    setAuto: async () => updateStatus,
    check: async () => updateStatus,
    download: async () => updateStatus,
    install: async () => updateStatus,
    onChanged: () => () => {},
  },
  ai: {
    setApiKey: async () => ({ ok: true, value: undefined }),
    note: {
      generate: async () => ({ ok: false, error: 'unused' }),
      cancel: async () => {},
      load: async (month) => ({ ok: true, value: { month, text: 'October began quietly.\n\nBy the second week you were writing about Sunday walks.', createdAt: '2026-10-31T20:00:00Z', model: 'claude-opus-5-5' } }),
      save: async () => ({ ok: false, error: 'unused' }),
      remove: async () => ({ ok: true, value: undefined }),
    },
    model: {
      status: async () => ({ state: 'ready', bytes: 81_000_000 }),
      download: async () => ({ ok: true, value: undefined }),
      remove: async () => ({ ok: true, value: undefined }),
      onChanged: () => () => {},
    },
    voice: {
      status: async () => ({ state: 'missing' }),
      download: async () => ({ ok: true, value: undefined }),
      remove: async () => ({ ok: true, value: undefined }),
      onChanged: () => () => {},
    },
  },
  notes: {
    list: async () => ({ ok: true, value: notesList() }),
    load: async (id) => ({ ok: true, value: { ...sampleNote, id } }),
    create: async () => ({ ok: true, value: { ...sampleNote, id: 'new', title: '', blocks: [{ id: 'n1', type: 'p', text: '' }] } }),
    save: async (n) => ({ ok: true, value: n }),
    remove: async () => ({ ok: true, value: undefined }),
    folders: async () => ({ ok: true, value: ['Uni', 'Uni/Semester 3'] }),
    addFolder: async (p) => ({ ok: true, value: [p] }),
    renameFolder: async () => ({ ok: true, value: [] }),
    removeFolder: async () => ({ ok: true, value: [] }),
    move: async (id) => ({ ok: true, value: { ...notesList()[0], id } }),
    onChanged: () => () => {},
  },
  quickNote: { open: async () => {}, close: async () => {}, status: async () => ({ shortcut: true }) },
  topBar: {
    openToday: async () => {},
    closeToday: async () => {},
    setTray: async () => {},
    calendarStatus: async () => calStatus,
    connectCalendar: async () => calStatus,
    disconnectCalendar: async () => calStatus,
  },
  pages: {
    list: async () => ({ ok: true, value: pageList }),
    load: async (id) => ({ ok: true, value: { ...samplePage, id } }),
    create: async () => ({ ok: true, value: samplePage }),
    save: async (p) => ({ ok: true, value: p }),
    move: async () => ({ ok: true, value: undefined }),
    setFavourite: async () => ({ ok: true, value: undefined }),
    setFolder: async (id: string) => ({ ok: true, value: { ...pageList[0], id } }),
    trash: async () => ({ ok: true, value: undefined }),
    restore: async () => ({ ok: true, value: undefined }),
    remove: async () => ({ ok: true, value: undefined }),
    duplicate: async () => ({ ok: true, value: samplePage }),
    restoreVersion: async () => ({ ok: true, value: samplePage }),
    backlinks: async () => ({ ok: true, value: [{ kind: 'note', id: 'n1', title: 'Plan for Friday' }, { kind: 'entry', id: '2026-12-09', title: 'A long day' }] }),
  },
  databases: {
    list: async () => ({ ok: true, value: [{ id: 'db-1', title: 'Tasks', rows: 2, updatedAt: '' }] }),
    load: async () => ({ ok: true, value: sampleDb }),
    create: async () => ({ ok: true, value: sampleDb }),
    save: async (d) => ({ ok: true, value: d }),
    remove: async () => ({ ok: true, value: undefined }),
  },
  localAi: {
    status: async () => ({ enabled: aiFeatures['notepad-ai'] === true, reachable: true, models: ['qwen3.5:4b', 'qwen2.5-coder:7b'], model: 'qwen3.5:4b' }),
    run: async () => ({ ok: true, value: { kind: 'items', items: ['Book the lab'], model: 'qwen3.5:4b' } }),
    cancel: async () => {},
    models: async () => ({
      reachable: true,
      installed: [
        { name: 'qwen3.5:4b', embedding: false, coder: false },
        { name: 'nomic-embed-text:latest', embedding: true, coder: false },
      ],
      roles: { chat: 'qwen3.5:4b', embed: 'nomic-embed-text:latest', quick: 'qwen3.5:4b', code: 'qwen3.5:4b' },
      picked: {},
    }),
    setModel: async () => ({ ok: true, value: undefined }),
    index: {
      status: async () => ({ state: aiFeatures['ask-notes'] ? 'ready' : 'off', model: 'nomic-embed-text:latest', done: 0, total: 0, passages: 42 }),
      refresh: async () => ({ ok: true, value: { state: 'ready', model: 'nomic-embed-text:latest', done: 0, total: 0, passages: 42 } }),
      forget: async () => ({ ok: true, value: undefined }),
      onChanged: () => () => {},
    },
    search: async () => ({ ok: true, value: [{ kind: 'page', id: 'p1', title: 'Semester project', snippet: 'Offline first, demo on Friday.', score: 0.71, when: '2026-12-10T10:00:00Z' }] }),
    ask: async () => ({ ok: true, value: 'a1' }),
    summariseWeek: async () => ({ ok: true, value: 'a2' }),
    stop: async () => {},
    onAsk: () => () => {},
    code: { explain: async () => ({ ok: true, value: 'a3' }), fix: async () => ({ ok: true, value: { code: 'x', changes: [], model: 'm' } }), suggest: async () => ({ ok: true, value: '' }) },
    mindMap: async () => ({ ok: true, value: { title: 'Idea', children: [{ title: 'One' }] } }),
  },
  vault: {
    info: async () => ({ path: '/home/me/Paroh' }),
    choose: async () => null,
    confirmChoice: async () => null,
    reveal: async () => '',
    export: async () => ({ ok: true, value: null }),
    import: async () => ({ ok: true, value: null }),
    onExportProgress: () => () => {},
    onChanged: () => () => {},
  },
} satisfies ParohApi;

const entries: EntrySummary[] = [
  { date: '2026-10-01', title: 'A quiet morning', mood: 'ok', tags: ['calm'], excerpt: 'Sample text' },
  { date: '2026-09-29', title: '', tags: [], excerpt: '' },
];

/** `hostTag` is `div` for screens that render their own `<main>` (onboarding). */
async function violations(ui: ReactElement, hostTag: 'main' | 'div' = 'main', prepare?: ((host: HTMLElement) => void) | ((host: HTMLElement) => void)[], expectShown?: string) {
  const host = document.createElement(hostTag);
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<RecorderProvider>{ui}</RecorderProvider>));
  await act(async () => {});
  // Each step runs on its own, so the next one sees what the last one changed.
  for (const step of prepare ? [prepare].flat() : []) {
    await act(async () => step(host));
    await act(async () => {});
  }
  // A step that should have opened something (a menu, a popover) really did.
  const shown = expectShown ? (host.querySelector(expectShown) ?? document.querySelector(expectShown)) : null;
  if (expectShown && !shown) throw new Error(`${expectShown} did not appear`);
  // A dialog drawn on the body (a portal, like the camera) is checked where it is.
  const scope = shown && !host.contains(shown) ? ((shown.closest('body > *') as HTMLElement | null) ?? host) : host;
  // Colour contrast needs real layout, which jsdom does not have.
  const result = await axe.run(scope, { rules: { 'color-contrast': { enabled: false } } });
  act(() => root.unmount());
  host.remove();
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

afterEach(() => {
  document.body.innerHTML = '';
  aiFeatures = {};
});

describe('accessibility (axe-core)', () => {
  it('Canvas has no violations, with and without entries', async () => {
    const noop = () => {};
    expect(await violations(<CanvasPage today="2026-10-02" entries={entries} loadError={null} onOpenEntry={noop} onEntriesChanged={noop} onNavigate={noop} />)).toEqual([]);
    expect(await violations(<CanvasPage today="2026-10-02" entries={[]} loadError={null} onOpenEntry={noop} onEntriesChanged={noop} onNavigate={noop} />)).toEqual([]);
  });

  it('Sidebar has no violations', async () => {
    const noop = () => {};
    expect(await violations(<Sidebar view={{ name: 'canvas' }} today="2026-10-02" vaultPath="/home/me/Paroh" onNavigate={noop} onChooseVault={noop} onOpenPalette={noop} />)).toEqual([]);
  });

  it('Paroh 2 shell has no violations: top bar, section tabs, dock, command palette, footer', async () => {
    const noop = () => {};
    const gear = { current: null };
    expect(
      await violations(
        <TopBar crumb="Write  /  Today" navOpen={false} onMenu={noop} onOpenPalette={noop} onOpenSettings={noop} showSearch onRoomSettings={noop} roomSettingsOpen={false} roomLabel="Today" gearRef={gear} />,
        'div',
      ),
    ).toEqual([]);
    // The layout buttons for a screen with all three panels, and one with none.
    expect(
      await violations(
        <TopBar crumb="Write  /  Notes" navOpen={false} onMenu={noop} onOpenPalette={noop} onOpenSettings={noop} roomSettingsOpen={false} roomLabel="Notes" gearRef={gear} layout={<LayoutToggles screen="notes" navStyle="dock" navHidden={false} />} />,
        'div',
      ),
    ).toEqual([]);
    expect(await violations(<LayoutToggles screen={null} navStyle="sidebar" navHidden />, 'div')).toEqual([]);
    expect(await violations(<SectionTabs view={{ name: 'calendar' }} today="2026-10-02" onNavigate={noop} />)).toEqual([]);
    expect(await violations(<Dock today="2026-10-02" view={{ name: 'canvas' }} onNavigate={noop} onOpenPalette={noop} />)).toEqual([]);
    expect(await violations(<CommandPalette today="2026-10-02" onClose={noop} onNavigate={noop} onSearch={noop} onVoice={noop} />)).toEqual([]);
    expect(await violations(<AppFooter today="2026-10-02" vaultPath="/home/me/Paroh" onNavigate={noop} />, 'div')).toEqual([]);
  });

  it('Calendar and All Entries pages have no violations', async () => {
    const noop = () => {};
    expect(await violations(<CalendarPage today="2026-10-02" entries={entries} onOpenEntry={noop} />)).toEqual([]);
    expect(await violations(<AllEntriesPage query="morning" onQuery={noop} onOpenEntry={noop} />)).toEqual([]);
  });

  it('Timeline has no violations: entries by month, on this day, year chips, and no entries yet', async () => {
    const noop = () => {};
    const story: EntrySummary[] = [
      ...entries,
      { date: '2025-10-02', title: 'A year back', mood: 'good', tags: ['travel'], excerpt: 'The hills.', cover: 'gradient:dawn' },
    ];
    expect(await violations(<TimelinePage today="2026-10-02" entries={story} onOpenEntry={noop} />)).toEqual([]);
    expect(await violations(<TimelinePage today="2026-10-02" entries={[]} onOpenEntry={noop} />)).toEqual([]);
  });

  it('Habits, To-Do and Audio Logs pages have no violations', async () => {
    const noop = () => {};
    expect(await violations(<HabitsPage today="2026-10-02" />)).toEqual([]);
    // A habit opened for its details, and the form for a new habit.
    expect(await violations(<HabitsPage today="2026-10-02" />, 'main', (host) => host.querySelector<HTMLButtonElement>('.habit-more')!.click(), '.habit-details')).toEqual([]);
    expect(await violations(<HabitsPage today="2026-10-02" />, 'main', (host) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('New habit'))!.click(), '.habit-form')).toEqual([]);
    expect(await violations(<TodoPage today="2026-10-02" />)).toEqual([]);
    // A task card with its subtasks folded open.
    expect(await violations(<TodoPage today="2026-10-02" />, 'main', (host) => host.querySelector<HTMLButtonElement>('.task-steps-toggle')!.click(), '.task-card .subtasks')).toEqual([]);
    expect(await violations(<AudioLogsPage today="2026-10-02" onOpenEntry={noop} />)).toEqual([]);
  });

  it('Daily English has no violations: today, a peek ahead, and the words seen in the last two weeks', async () => {
    const press = (label: string) => (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(label))!.click();
    expect(await violations(<DailyWordsCard today="2026-10-02" />)).toEqual([]);
    expect(await violations(<DailyWordsCard today="2026-10-02" />, 'main', [press('Next'), press('Seen in the last')], '.words-seen')).toEqual([]);
  });

  it('Money page has no violations: each tab, adding, editing, the budget, the settled list and a loan schedule', async () => {
    const click = (label: string) => (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes(label) || b.getAttribute('aria-label')?.startsWith(label))!.click();
    const tab = (label: string) => (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent === label)!.click();
    const page = () => <MoneyPage today="2026-10-02" />;
    try {
      // Spending is the first tab.
      expect(await violations(page(), 'main', [], '.spend-bars')).toEqual([]);
      expect(await violations(page(), 'main', click('Edit'), '.money-row.editing')).toEqual([]);
      expect(await violations(page(), 'main', click('5,000 a month'), '#spend-budget-input')).toEqual([]);
      // Owed: what others owe you and what you owe.
      expect(await violations(page(), 'main', tab('Owed'), '.money-row.take')).toEqual([]);
      expect(await violations(page(), 'main', [tab('Owed'), click('Settled')], '.money-row.settled')).toEqual([]);
      expect(await violations(page(), 'main', [tab('Owed'), click('Edit')], '.money-row.editing')).toEqual([]);
      // Loans: a loan card, its schedule, a payment, the add form and editing.
      expect(await violations(page(), 'main', [tab('Loans'), click('Schedule')], '.loan-table')).toEqual([]);
      expect(await violations(page(), 'main', [tab('Loans'), click('Add a payment')], '.loan-payment-form')).toEqual([]);
      expect(await violations(page(), 'main', [tab('Loans'), click('Add a loan')], '.loan-form')).toEqual([]);
      expect(await violations(page(), 'main', [tab('Loans'), click('Edit Bike loan')], '.loan-card.editing')).toEqual([]);
    } finally {
      localStorage.removeItem('paroh.money.tab');
    }
  });

  it('Healing Prompts page has no violations', async () => {
    const noop = () => {};
    expect(await violations(<HealingPromptsPage today="2026-10-02" entryDates={entries.map((e) => e.date)} onOpenEntry={noop} onChanged={noop} />)).toEqual([]);
  });

  it('Chapters page has no violations', async () => {
    const noop = () => {};
    expect(await violations(<ChaptersPage today="2026-10-02" onOpenEntry={noop} onOpenRange={noop} />)).toEqual([]);
  });

  it('Look back, with its Month and Life stories switch, has no violations', async () => {
    const noop = () => {};
    expect(await violations(<ChaptersPage today="2026-10-02" onOpenEntry={noop} onOpenRange={noop} switcher={<LookBackSwitch value="chapters" onChange={noop} />} />)).toEqual([]);
    expect(await violations(<HorizonsPage today="2026-10-02" entries={entries} onOpenEntry={noop} switcher={<LookBackSwitch value="horizons" onChange={noop} />} />)).toEqual([]);
  });

  it('Horizons timeline, list and story editor have no violations', async () => {
    const noop = () => {};
    expect(await violations(<HorizonsPage today="2026-10-02" entries={entries} onOpenEntry={noop} />)).toEqual([]);
    expect(await violations(<HorizonsPage today="2026-10-02" entries={entries} onOpenEntry={noop} initialView="list" />)).toEqual([]);
    const save = async () => ({ ok: true as const, value: undefined });
    expect(await violations(<LifeStoryEditor story={story} initialArea="health" areas={['career', 'health']} entries={entries} today="2026-10-02" onSave={save} onDelete={save} onClose={noop} onOpenEntry={noop} />)).toEqual([]);
  });

  it('Settings and onboarding have no violations', async () => {
    const noop = () => {};
    expect(await violations(<SettingsPage onVaultChanged={noop} />)).toEqual([]);
    expect(await violations(<OnboardingPage onDone={noop} />, 'div')).toEqual([]);
  });

  it('AI features have no violations when switched on: settings, Editor’s Note, transcripts', async () => {
    const noop = () => {};
    aiFeatures = { 'editors-note': true, transcription: true };
    expect(await violations(<SettingsPage onVaultChanged={noop} />)).toEqual([]);
    expect(await violations(<ChaptersPage today="2026-10-02" onOpenEntry={noop} onOpenRange={noop} />)).toEqual([]);
    expect(await violations(<AudioLogsPage today="2026-10-02" onOpenEntry={noop} />)).toEqual([]);
  });

  it('the gear panel has no violations in each kind of room, with its features off and on', async () => {
    const noop = () => {};
    const gear = { current: null };
    for (const room of ['notepad', 'home', 'pages', 'habits'] as const) {
      expect(await violations(<RoomSettings room={room} label={room} anchor={gear} onClose={noop} onOpenAll={noop} />, 'div', undefined, '.room-settings')).toEqual([]);
    }
    aiFeatures = { transcription: true, 'read-aloud': true, 'notepad-ai': true };
    expect(await violations(<RoomSettings room="notepad" label="Notepad" focus="transcription" anchor={gear} onClose={noop} onOpenAll={noop} />, 'div', undefined, '.room-settings-models')).toEqual([]);
  });

  it('the camera has no violations, even when there is no camera to open', async () => {
    const noop = () => {};
    expect(await violations(<CameraDialog onCapture={noop} onClose={noop} />, 'div', undefined, '.cam')).toEqual([]);
    expect(await violations(<CameraDialog onCapture={noop} onClose={noop} allowVideo={false} />, 'div', undefined, '.cam')).toEqual([]);
  });

  it('the phone layout has no violations: settings, onboarding, audio logs, sidebar', async () => {
    const noop = () => {};
    const api = window.paroh as { platform: string };
    api.platform = 'mobile';
    try {
      expect(await violations(<SettingsPage onVaultChanged={noop} />)).toEqual([]);
      expect(await violations(<OnboardingPage onDone={noop} />, 'div')).toEqual([]);
      expect(await violations(<AudioLogsPage today="2026-10-02" onOpenEntry={noop} />)).toEqual([]);
      expect(await violations(<Sidebar view={{ name: 'canvas' }} today="2026-10-02" vaultPath="Documents/Paroh" onNavigate={noop} onChooseVault={noop} />)).toEqual([]);
    } finally {
      api.platform = 'desktop';
    }
  });

  it('Notes has no violations: a note, AI tools on and off, no notes at all, and a page beside the list', async () => {
    const noop = () => {};
    expect(await violations(<NotepadPage openId="2026-12-09-214100-abcd" onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    aiFeatures = { 'notepad-ai': true, transcription: true };
    expect(await violations(<NotepadPage onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    aiFeatures = {};
    noNotes = true;
    expect(await violations(<NotepadPage onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    noNotes = false;
    localStorage.setItem('paroh.pages.tabs', JSON.stringify({ tabs: ['p1'], active: 'p1' }));
    expect(await violations(<NotepadPage page={{ id: 'p1' }} onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    localStorage.removeItem('paroh.pages.tabs');
    // Every panel hidden: no list, no AI tools, the dictation bar folded to one line.
    aiFeatures = { 'notepad-ai': true, transcription: true };
    for (const side of ['left', 'right', 'bottom']) localStorage.setItem(`paroh.panel.notes.${side}`, 'off');
    expect(await violations(<NotepadPage openId="2026-12-09-214100-abcd" onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    for (const side of ['left', 'right', 'bottom']) localStorage.removeItem(`paroh.panel.notes.${side}`);
    aiFeatures = {};
    // Source and Split views, with line numbers and the margin line.
    for (const mode of ['source', 'split']) {
      localStorage.setItem('paroh.notes.mode', mode);
      expect(await violations(<NotepadPage openId="2026-12-09-214100-abcd" onOpen={noop} onOpenPage={noop} onNavigate={noop} />)).toEqual([]);
    }
    localStorage.removeItem('paroh.notes.mode');
    // The board, at the top and inside a folder.
    const items = [
      { id: 'n1', title: 'Photosynthesis', text: 'Plants turn light into sugar', tags: ['biology'], folder: 'Uni/Semester 3', pinned: true, archived: false, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-02T09:00:00Z', spokenSeconds: 12, words: 6 },
      { id: 'n2', title: '', text: 'Milk and bread', tags: [], pinned: false, archived: false, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', spokenSeconds: 0, words: 3 },
    ];
    const board = <NoteBoard items={items} pages={[]} folders={['Uni', 'Uni/Semester 3']} onOpenNote={noop} onOpenPage={noop} onMoveNote={noop} onNew={noop} />;
    expect(await violations(board)).toEqual([]);
    localStorage.setItem('paroh.notes.board.scope', 'Uni');
    expect(await violations(board)).toEqual([]);
    localStorage.removeItem('paroh.notes.board.scope');
    // The graph, with folders and with tags.
    localStorage.setItem('paroh.notes.graph.tags', 'on');
    expect(await violations(<NoteGraph items={items} pages={[]} folders={['Uni', 'Uni/Semester 3']} onOpenNote={noop} onOpenPage={noop} onOpenFolder={noop} onBoard={noop} />)).toEqual([]);
    localStorage.removeItem('paroh.notes.graph.tags');
    // The folder view, at the top and inside a folder, as tiles and as a list.
    const files = <NoteFiles items={items} pages={[]} folders={['Uni', 'Uni/Semester 3']} onOpenNote={noop} onOpenPage={noop} onMoveNote={noop} onMovePage={noop} onAddFolder={noop} onNewNote={noop} onBoard={noop} onGraph={noop} />;
    expect(await violations(files)).toEqual([]);
    localStorage.setItem('paroh.notes.files.path', 'Uni');
    localStorage.setItem('paroh.notes.files.look', 'list');
    expect(await violations(files)).toEqual([]);
    localStorage.removeItem('paroh.notes.files.path');
    localStorage.removeItem('paroh.notes.files.look');
    // A flow diagram and a board card in the finished note.
    expect(await violations(<NotePreview blocks={[newBlock('p', 'Plan'), newBlock('flow', 'How it ships', { src: 'Idea -> {Ready?}\n{Ready?} -yes-> (Ship)' }), newBlock('board', 'Trip wall', { src: 'b1' })]} />)).toEqual([]);
  });

  it('Pages has no violations: the tree, a page with blocks, the right column, and every database view', async () => {
    localStorage.setItem('paroh.pages.tabs', JSON.stringify({ tabs: ['p1', 'trash'], active: 'p1' }));
    expect(await violations(<PagesPage onNavigate={() => {}} />)).toEqual([]);
    localStorage.setItem('paroh.pages.tabs', JSON.stringify({ tabs: ['trash'], active: 'trash' }));
    expect(await violations(<PagesPage onNavigate={() => {}} />)).toEqual([]);
    for (const view of ['board', 'table', 'calendar', 'gallery']) expect(await violations(<DatabaseView id="db-1" viewId={view} full />)).toEqual([]);
    localStorage.removeItem('paroh.pages.tabs');
  });

  it('Boards list and a board have no violations', async () => {
    const noop = () => {};
    expect(await violations(<BoardsPage today="2026-10-02" />)).toEqual([]);
    const board: Board = {
      schema_version: 1,
      id: 'plans',
      title: 'Plans',
      createdAt: '2026-10-02T09:00:00.000Z',
      updatedAt: '2026-10-02T09:00:00.000Z',
      items: [
        { id: 'a', type: 'sticky', x: 0, y: 0, w: 200, h: 200, color: '#fde68a', text: 'Idea' },
        { id: 'b', type: 'checklist', x: 240, y: 0, w: 240, h: 160, title: 'Bring', color: '#cfe4f7', entries: [{ text: 'Tea', done: true }] },
        { id: 'c', type: 'shape', shape: 'ellipse', x: 0, y: 240, w: 160, h: 100, fill: '#fdd5b8', stroke: 'ink', text: 'Walk' },
        { id: 'd', type: 'frame', x: -20, y: -40, w: 600, h: 400, title: 'Week', color: '#e3d7f6' },
        { id: 'e', type: 'connector', from: { id: 'a', x: 200, y: 100 }, to: { id: 'c', x: 80, y: 240 }, style: 'elbow', head: 'end', color: 'ink', x: 80, y: 100, w: 120, h: 140, label: 'then' },
        { id: 'f', type: 'chart', kind: 'bar', title: 'Week', values: [1, 3, 2], labels: ['M', 'T', 'W'], color: 'accent', x: 600, y: 0, w: 320, h: 220 },
        { id: 'g', type: 'table', cells: [['Task', 'Due'], ['Demo', 'Fri']], x: 600, y: 260, w: 300, h: 100 },
        { id: 'h', type: 'timer', seconds: 300, x: 600, y: 400, w: 150, h: 64, locked: true },
        { id: 'i', type: 'comment', text: 'Check', x: 300, y: 300, w: 30, h: 30 },
        { id: 'j', type: 'sticker', icon: 'heart', color: 'ink', x: 500, y: 400, w: 72, h: 72 },
        { id: 'k', type: 'shape', shape: 'star', x: 300, y: 420, w: 160, h: 150, fill: 'ink', stroke: 'ink', text: 'Win', mind: true, votes: 2 },
      ],
    };
    expect(await violations(<BoardEditor initial={board} today="2026-10-02" onBack={noop} />)).toEqual([]);
    expect(await violations(<BoardEditor initial={{ ...board, tone: 'bw' }} today="2026-10-02" onBack={noop} />)).toEqual([]);
    for (const tab of ['Elements', 'Templates', 'Text', 'Uploads']) {
      const pick = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent === tab)?.click();
      expect(await violations(<BoardLibraryPanel pictures={[{ src: 'media/2026-10/a.png', w: 200, h: 150 }]} onAdd={noop} onPickPictures={noop} onDropFiles={noop} />, 'main', pick)).toEqual([]);
    }
    const sel = board.items.filter((i) => i.id === 'c' || i.id === 'k');
    expect(await violations(<BoardSelectionBar selection={sel} left={200} top={200} onPatch={noop} onAlign={noop} onLayer={noop} onGroup={noop} onLock={noop} onDuplicate={noop} onDelete={noop} />)).toEqual([]);
    expect(await violations(<BoardSelectionBar selection={[board.items[4]]} left={200} top={200} onPatch={noop} onAlign={noop} onLayer={noop} onGroup={noop} onLock={noop} onDuplicate={noop} onDelete={noop} />)).toEqual([]);
  });

  it('Monthly and yearly planners and the plan dialog have no violations', async () => {
    const noop = () => {};
    const page = <PlannerPage today="2026-10-02" entries={entries} onOpenEntry={noop} />;
    const click = (label: string) => (host: HTMLElement) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)?.click();
    expect(await violations(page)).toEqual([]);
    expect(await violations(page, 'main', click('Year'))).toEqual([]);
    expect(await violations(page, 'main', click('Add plan'))).toEqual([]);
  });

  it('Task details panel has no violations, with comments and subtasks', async () => {
    const noop = () => {};
    const yes = async () => true;
    const task: Task = { ...tasks[1], notes: 'Two scenes left', priority: 'high', comments: [{ id: 'c1', text: 'Drafted the first', at: '2026-10-02T09:00:00.000Z' }] };
    const detail = (t: Task) => <TaskDetail task={t} today="2026-10-02" onClose={noop} onUpdate={yes} onComment={yes} onUncomment={noop} onSubtask={yes} onToggleDone={noop} onRemove={noop} />;
    expect(await violations(detail(task))).toEqual([]);
    expect(await violations(detail({ ...task, subtasks: undefined }))).toEqual([]);
    // Every subtask ticked: the gentle "mark the task done?" line shows, and a deleted subtask offers Undo.
    const allDone = { ...task, subtasks: task.subtasks!.map((s) => ({ ...s, done: true })) };
    expect(await violations(detail(allDone), 'main', undefined, '.subtask-all-done')).toEqual([]);
    expect(await violations(detail(allDone), 'main', (host) => host.querySelector<HTMLButtonElement>('.subtask-delete')!.click(), '.subtask-undo')).toEqual([]);
  });

  it('subtasks: Enter adds one, ticking and deleting send changes, and all ticked asks before completing the task', async () => {
    const changes: SubtaskChange[] = [];
    let completed = 0;
    const host = document.createElement('main');
    document.body.appendChild(host);
    const root = createRoot(host);
    const show = (t: Task) => act(async () => root.render(<SubtaskList task={t} onChange={async (c) => (changes.push(c), true)} onCompleteTask={() => completed++} />));
    await show(tasks[1]);
    const add = host.querySelector<HTMLInputElement>('input[aria-label="Add a subtask"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(add, 'Read it aloud');
      add.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => add.form!.requestSubmit());
    await act(async () => host.querySelector<HTMLInputElement>('input[aria-label="Done: Write the ending"]')!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Delete subtask: Outline the scenes"]')!.click());
    expect(changes).toEqual([
      { kind: 'add', text: 'Read it aloud' },
      { kind: 'toggle', subtaskId: 's2' },
      { kind: 'remove', subtaskId: 's1' },
    ]);
    expect(host.querySelector('.subtask-all-done')).toBeNull();
    await show({ ...tasks[1], subtasks: tasks[1].subtasks!.map((x) => ({ ...x, done: true })) });
    await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Mark done')!.click());
    expect(completed).toBe(1);
    await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Not yet')!.click());
    expect(host.querySelector('.subtask-all-done')).toBeNull();
    act(() => root.unmount());
  });

  it('Editor metadata rail has no violations', async () => {
    const noop = () => {};
    expect(await violations(<MetadataRail mood="sad" tags={['family']} words={12} minutes={1} backlinks={[{ date: '2026-09-29', title: 'Linked' }]} onOpenEntry={noop} onMood={noop} onTags={noop} onDelete={noop} />)).toEqual([]);
  });

  it('local AI has no violations: Ask Paroh, Library, Read aloud, code help, AI mind map and model choices', async () => {
    const noop = () => {};
    expect(await violations(<AskPanel onClose={noop} onNavigate={noop} />, 'div')).toEqual([]);
    aiFeatures = { 'ask-notes': true };
    expect(await violations(<AskPanel onClose={noop} onNavigate={noop} />, 'div')).toEqual([]);
    expect(await violations(<AskPanel start={{ kind: 'ask', question: 'What did I decide about the project?' }} onClose={noop} onNavigate={noop} />, 'div')).toEqual([]);
    expect(await violations(<LibraryPage onNavigate={noop} />)).toEqual([]);
    const byMeaning = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('.lib-meaning')?.click();
    expect(await violations(<LibraryPage onNavigate={noop} />, 'main', byMeaning, '.lib-meaning[aria-pressed="true"]')).toEqual([]);

    const settings = readVoiceSettings();
    const card = (props: Partial<Parameters<typeof ReadAloudCard>[0]>) => (
      <ReadAloudCard playing={false} hasText settings={settings} engine="neural" voiceOn voiceModel={{ state: 'missing' }} loading={null} error={null} onSettings={noop} onPlay={noop} onStop={noop} {...props} />
    );
    expect(await violations(card({}))).toEqual([]);
    expect(await violations(card({ voiceModel: { state: 'downloading', receivedBytes: 40_000_000, totalBytes: null, file: 'onnx/model_quantized.onnx' } }))).toEqual([]);
    expect(await violations(card({ voiceModel: { state: 'ready', bytes: 99_000_000 }, playing: true, loading: 40, error: 'The neural voice stopped.' }))).toEqual([]);
    expect(await violations(card({ engine: 'system' }))).toEqual([]);

    const editor = new Editor({ extensions: [Document, Paragraph, Text, CodeBlock], content: '<pre><code class="language-ts">const a = 1;</code></pre>' });
    editor.commands.setTextSelection(3);
    expect(await violations(<CodeHelpBar editor={editor} enabled={false} onTurnOn={noop} onSuggest={noop} />, 'main', undefined, '.pg-codebar')).toEqual([]);
    expect(await violations(<CodeHelpBar editor={editor} enabled onTurnOn={noop} onSuggest={noop} />, 'main', undefined, '.pg-codebar button')).toEqual([]);
    editor.destroy();

    const board: Board = { schema_version: 1, id: 'ideas', title: 'Ideas', createdAt: '2026-10-02T09:00:00.000Z', updatedAt: '2026-10-02T09:00:00.000Z', items: [] };
    const capture = HTMLElement.prototype.setPointerCapture;
    HTMLElement.prototype.setPointerCapture = () => {};
    const aiPop = [
      (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[aria-label="AI mind map"]')?.click(),
      (host: HTMLElement) => host.querySelector('.board-stage')?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 200, button: 0 })),
    ];
    try {
      expect(await violations(<BoardEditor initial={board} today="2026-10-02" onBack={noop} />, 'main', aiPop, '.board-ai-pop')).toEqual([]);
      aiFeatures = { 'board-ai': true, 'ask-notes': true, 'notepad-ai': true, 'read-aloud': true };
      expect(await violations(<BoardEditor initial={board} today="2026-10-02" onBack={noop} />, 'main', aiPop, '.board-ai-pop input')).toEqual([]);
    } finally {
      HTMLElement.prototype.setPointerCapture = capture;
    }
    expect(await violations(<SettingsPage onVaultChanged={noop} />, 'main', undefined, '.ai-roles select')).toEqual([]);
  });

  it('updates have no violations in any state, and the top-bar chip only shows when a version waits', async () => {
    const noop = () => {};
    const base = { current: '0.1.0', installer: 'deb' as const, auto: true };
    const states: UpdateStatus[] = [
      { ...base, phase: 'off' },
      { ...base, phase: 'unsupported', reason: 'This copy comes from the Snap Store, which keeps Paroh up to date for you.', installer: null },
      { ...base, phase: 'idle' },
      { ...base, phase: 'checking' },
      { ...base, phase: 'current', checkedAt: '2026-12-14T10:00:00.000Z' },
      { ...base, phase: 'available', version: '0.2.0', notes: 'Paroh 2.\n• Local AI\n• Neural voice', megabytes: 108 },
      { ...base, phase: 'downloading', version: '0.2.0', percent: 42 },
      { ...base, phase: 'ready', version: '0.2.0' },
      { ...base, phase: 'error', message: 'Paroh couldn’t reach GitHub. Check your internet connection and try again.' },
    ];
    try {
      for (const state of states) {
        updateStatus = state;
        expect(await violations(<UpdatesPanel />, 'main', undefined, '.updates')).toEqual([]);
      }
      updateStatus = { ...base, phase: 'ready', version: '0.2.0' };
      expect(await violations(<UpdatePill onOpen={noop} />, 'div', undefined, '.update-pill')).toEqual([]);
      expect(await violations(<UpdateReadyCard />, 'div', undefined, '.update-ready')).toEqual([]);
      updateStatus = { ...base, phase: 'ready', version: '0.2.0', installer: 'windows', auto: false };
      expect(await violations(<UpdateReadyCard />, 'div', undefined, '.update-ready')).toEqual([]);
    } finally {
      updateStatus = { ...base, phase: 'off' };
    }
  });

  it('the Today panel and the Ubuntu top bar settings have no violations', async () => {
    expect(await violations(<TodayPanel />, 'main', undefined, '.tp')).toEqual([]);
    const settings = { vaultPath: '/home/me/Paroh', onboarded: true, aiFeatures, reminderTime: '21:00', version: '0.1.0', hasApiKey: false, apiKeyEncrypted: true, trayIcon: true };
    const states: UbuntuCalendarStatus[] = [
      { connected: false, command: null, feed: '/x.ics' },
      { connected: true, command: null, feed: '/x.ics' },
      { connected: null, command: "mkdir -p ~/.config/evolution/sources && cat > ~/.config/evolution/sources/paroh-calendar.source <<'EOF'\n[Data Source]\nEOF", feed: '/x.ics' },
    ];
    try {
      for (const state of states) {
        calStatus = state;
        expect(await violations(<TopBarSetting settings={settings} onChanged={() => {}} />, 'main', undefined, '#set-topbar')).toEqual([]);
      }
    } finally {
      calStatus = { connected: false, command: null, feed: '/x.ics' };
    }
  });
});
