import { describe, expect, it } from 'vitest';
import { SECTIONS, sideOf, toolOf, toolsOn } from '../../src/renderer/app/navigation';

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
    expect(toolOf({ name: 'pages', id: 'x' }, today)).toBe('pages');
    expect(toolOf({ name: 'library' }, today)).toBe('library');
  });

  it('keeps Mind to five tools and gives Home and Settings no side', () => {
    expect(toolsOn('mind').map((t) => t.label)).toEqual(['Today', 'Journal', 'Habits', 'Audio logs', 'Look back']);
    expect(toolsOn('make').map((t) => t.id)).toEqual(['notepad', 'pages', 'boards', 'planner', 'tasks', 'library']);
    expect(sideOf({ name: 'canvas' }, today)).toBeNull();
    expect(sideOf({ name: 'settings' }, today)).toBeNull();
    expect(sideOf({ name: 'boards' }, today)).toBe('make');
    expect(sideOf({ name: 'notepad' }, today)).toBe('make');
    expect(sideOf({ name: 'chapters' }, today)).toBe('mind');
  });

  it('marks exactly one section tab for each grouped page', () => {
    const journal = SECTIONS.journal!;
    expect(journal.filter((s) => s.matches({ name: 'calendar' }, today))).toHaveLength(1);
    expect(SECTIONS.today!.find((s) => s.matches({ name: 'editor', date: today }, today))?.label).toBe('Write');
    expect(SECTIONS.lookback!.map((s) => s.open(today).name)).toEqual(['chapters', 'horizons']);
  });
});
