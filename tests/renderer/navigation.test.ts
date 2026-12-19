import { describe, expect, it } from 'vitest';
import { GROUPS, SECTIONS, sideOf, tool, toolOf, toolsIn, toolsOn } from '../../src/renderer/app/navigation';

const today = '2026-12-12';

describe('navigation: Mind and Make', () => {
  it('puts every view under one tool', () => {
    expect(toolOf({ name: 'canvas' }, today)).toBe('home');
    expect(toolOf({ name: 'editor', date: today }, today)).toBe('today');
    expect(toolOf({ name: 'editor', date: '2026-12-01' }, today)).toBe('journal');
    expect(toolOf({ name: 'prompts' }, today)).toBe('today');
    expect(toolOf({ name: 'entries', query: 'rain' }, today)).toBe('journal');
    expect(toolOf({ name: 'horizons' }, today)).toBe('lookback');
    expect(toolOf({ name: 'todo' }, today)).toBe('tasks');
    expect(toolOf({ name: 'notepad', id: 'x' }, today)).toBe('notepad');
    // Pages open inside Notes, so the sidebar marks Notes.
    expect(toolOf({ name: 'pages', id: 'x' }, today)).toBe('notepad');
    expect(toolOf({ name: 'library' }, today)).toBe('library');
    expect(toolOf({ name: 'money' }, today)).toBe('money');
  });

  it('keeps Mind to five tools and gives Home and Settings no side', () => {
    expect(toolsOn('mind').map((t) => t.label)).toEqual(['Today', 'Journal', 'Habits', 'Audio logs', 'Look back']);
    expect(toolsOn('make').map((t) => t.id)).toEqual(['notepad', 'pages', 'boards', 'planner', 'tasks', 'money', 'library']);
    expect(sideOf({ name: 'canvas' }, today)).toBeNull();
    expect(sideOf({ name: 'settings' }, today)).toBeNull();
    expect(sideOf({ name: 'boards' }, today)).toBe('make');
    expect(sideOf({ name: 'notepad' }, today)).toBe('make');
    expect(sideOf({ name: 'chapters' }, today)).toBe('mind');
  });

  it('marks exactly one section tab for each grouped page', () => {
    const journal = SECTIONS.journal!;
    expect(journal.filter((s) => s.matches({ name: 'calendar' }, today))).toHaveLength(1);
    expect(journal.map((s) => s.label)).toEqual(['Timeline', 'Calendar', 'All entries']);
    expect(tool('journal').open(today)).toEqual({ name: 'timeline' });
    expect(toolOf({ name: 'timeline' }, today)).toBe('journal');
    expect(SECTIONS.today!.find((s) => s.matches({ name: 'editor', date: today }, today))?.label).toBe('Write');
    // Look back is one page now: it switches between the month and life stories in its own head, not in tabs.
    expect(SECTIONS.lookback).toBeUndefined();
    expect(tool('lookback').open(today)).toEqual({ name: 'chapters' });
    expect(toolOf({ name: 'chapters' }, today)).toBe('lookback');
  });
});

describe('navigation: Write, Plan and Remember', () => {
  it('lists every tool once, under one group, with Home and Settings outside them', () => {
    expect(GROUPS.map((g) => g.label)).toEqual(['Write', 'Plan', 'Remember']);
    expect(toolsIn('write').map((t) => t.id)).toEqual(['today', 'journal', 'notepad', 'boards']);
    expect(toolsIn('write', false).map((t) => t.label)).toEqual(['Today', 'Journal', 'Notes']);
    expect(toolsIn('plan').map((t) => t.id)).toEqual(['planner', 'tasks', 'habits', 'money']);
    expect(toolsIn('plan', false).map((t) => t.label)).toEqual(['Calendar', 'Tasks', 'Habits', 'Money']);
    expect(toolsIn('remember').map((t) => t.id)).toEqual(['audio', 'lookback', 'library']);
    const all = GROUPS.flatMap((g) => toolsIn(g.id).map((t) => t.id));
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain('home');
    expect(all).not.toContain('settings');
    expect(all).not.toContain('pages');
  });
});
