import { describe, expect, it } from 'vitest';
import { parseHabits, parseTasks, serializeHabits, serializeTasks } from '../../../src/shared/listMarkdown';
import type { Habit } from '../../../src/shared/types/Habit';
import type { Task } from '../../../src/shared/types/Task';

describe('tasks as Markdown', () => {
  const tasks: Task[] = [
    { id: 't1', text: 'Plain', createdDate: '2026-12-01', done: false },
    { id: 't2', text: 'Everything 😀 with emoji', createdDate: '2026-12-01', dueDate: '2026-12-20', done: true, doneDate: '2026-12-19', recurring: 'weekdays', priority: 'low', carriedOverFrom: '2026-12-18', stallReflection: 'Busy\nall week', notes: 'Line one\nLine two', comments: [{ id: 'c-1', at: '2026-12-02T10:00:00.000Z', text: 'First: with a colon\nand more' }] },
    { id: 't3', text: 'Medium', createdDate: '2026-12-02', done: false, priority: 'medium', recurring: 'daily', dueDate: '2026-12-03' },
    {
      id: 't4',
      text: 'With steps',
      createdDate: '2026-12-03',
      done: false,
      notes: 'Notes after steps\n- a dash line inside the notes',
      subtasks: [
        { id: 's-1', text: 'First step', done: true },
        { id: 's-2', text: 'Second step: with a colon', done: false },
      ],
      comments: [{ id: 'c-2', at: '2026-12-03T10:00:00.000Z', text: 'A comment\n- [ ] that looks like a step' }],
    },
  ];

  it('reads back exactly what it wrote', () => {
    expect(parseTasks(serializeTasks(tasks), '2000-01-01')).toEqual(tasks);
  });

  it('reads a checklist written by hand, with or without fields', () => {
    const md = ['- [ ] Water plants', '- [X] Pay rent 📅 2026-12-01', '* [ ] Book flights 🔺 🔁 every week', 'Some loose text', '- not a task'].join('\n');
    const read = parseTasks(md, '2026-12-17');
    expect(read.map((t) => [t.text, t.done, t.dueDate, t.priority, t.recurring])).toEqual([
      ['Water plants', false, undefined, undefined, undefined],
      ['Pay rent', true, '2026-12-01', undefined, undefined],
      ['Book flights', false, undefined, 'high', 'weekly'],
    ]);
    // Ids stay the same from one read to the next until Paroh writes them down.
    expect(parseTasks(md, '2026-12-17').map((t) => t.id)).toEqual(read.map((t) => t.id));
  });

  it('writes subtasks as an indented checklist under their task', () => {
    const md = serializeTasks([tasks[3]]);
    expect(md).toContain('- [ ] With steps ➕ 2026-12-03 🆔 t4\n    - [x] First step 🆔 s-1\n    - [ ] Second step: with a colon 🆔 s-2\n    - notes:');
  });

  it('reads a file without subtasks the same as before', () => {
    const old = serializeTasks(tasks.slice(0, 3));
    expect(parseTasks(old, '2000-01-01')).toEqual(tasks.slice(0, 3));
    expect(parseTasks(old, '2000-01-01').some((t) => 'subtasks' in t)).toBe(false);
  });

  it('reads indented checklist lines typed by hand as subtasks, never as tasks', () => {
    const md = ['- [ ] Move house', '  - [ ] Pack books', '  - [x] Book the van', '\t- [ ] Tab indented', '    - notes: careful', '- [ ] Next task'].join('\n');
    const read = parseTasks(md, '2026-12-17');
    expect(read.map((t) => t.text)).toEqual(['Move house', 'Next task']);
    expect(read[0].subtasks!.map((s) => [s.text, s.done])).toEqual([
      ['Pack books', false],
      ['Book the van', true],
      ['Tab indented', false],
    ]);
    expect(read[0].notes).toBe('careful');
    expect(read[1].subtasks).toBeUndefined();
    // Hand-typed subtasks get ids that are unique and stay the same between reads.
    const ids = read[0].subtasks!.map((s) => s.id);
    expect(new Set(ids).size).toBe(3);
    expect(parseTasks(md, '2026-12-17')[0].subtasks!.map((s) => s.id)).toEqual(ids);
    // Once saved, they read back the same.
    expect(parseTasks(serializeTasks(read), '2026-12-17')).toEqual(read);
  });

  it('gives a copied subtask line its own id', () => {
    const md = '- [ ] Trip 🆔 t\n    - [ ] Pack 🆔 s1\n    - [ ] Pack 🆔 s1\n';
    expect(parseTasks(md, '2026-12-17')[0].subtasks!.map((s) => s.id)).toEqual(['s1', 's1-2']);
  });
});

describe('habits as Markdown', () => {
  const habits: Habit[] = [
    { id: 'walk', name: 'Walk outside', frequency: 'daily', createdAt: '2026-11-01', archived: false },
    { id: 'gym', name: 'Gym', frequency: 'custom', customDays: [1, 3, 5], createdAt: '2026-11-02', archived: true, color: 'ocean' },
    { id: 'standup', name: 'Standup notes', frequency: 'weekdays', createdAt: '2026-11-03', archived: false, color: 'gold' },
  ];

  it('reads back exactly what it wrote', () => {
    expect(parseHabits(serializeHabits(habits), '2000-01-01')).toEqual(habits);
  });

  it('reads a habit typed by hand', () => {
    expect(parseHabits('- Stretch\n    - repeats: on tue, thu\n', '2026-12-17')).toEqual([{ id: 'stretch', name: 'Stretch', frequency: 'custom', customDays: [2, 4], createdAt: '2026-12-17', archived: false }]);
  });
});
