import { Mic, PenLine, Search } from 'lucide-react';
import { openShortcutSheet, withKeys } from './keymap';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Navigate } from './App';
import { isLab, TOOLS } from './navigation';
import { useLabs } from './devicePrefs';
import { PALETTES, TYPE_STYLES, setPalette, setTypeStyle } from './theme';
import { TOOL_ICONS } from './toolIcons';
import { openNewNote } from '../features/notepad/newNote';
import { openNewPage } from '../features/pages/newPage';
import { useOpenAsk } from '../features/ask/askContext';

interface Props {
  today: string;
  onClose: () => void;
  onNavigate: Navigate;
  /** Opens All entries with this search. */
  onSearch: (query: string) => void;
  onVoice: () => void;
}

interface Command {
  id: string;
  group: string;
  label: string;
  run: () => void;
}

/** Ctrl/Cmd+K: one box to jump anywhere, start something new, search the journal or change the look. */
export function CommandPalette({ today, onClose, onNavigate, onSearch, onVoice }: Props) {
  const openAsk = useOpenAsk();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  const labs = useLabs();
  const commands = useMemo<Command[]>(() => {
    const done = (fn: () => void) => () => {
      fn();
      onClose();
    };
    return [
      ...TOOLS.filter((t) => labs || !isLab(t.id)).map((t) => ({ id: `go-${t.id}`, group: t.side === 'mind' ? 'Mind' : t.side === 'make' ? 'Make' : 'Go to', label: t.label, run: done(() => onNavigate(t.open(today))) })),
      { id: 'new-entry', group: 'Create', label: 'Write today’s entry', run: done(() => onNavigate({ name: 'editor', date: today })) },
      { id: 'new-note', group: 'Create', label: 'New note', run: done(() => void openNewNote(onNavigate)) },
      { id: 'new-page', group: 'Create', label: 'New page', run: done(() => void openNewPage(onNavigate)) },
      { id: 'quick-note', group: 'Create', label: withKeys('Quick note', 'quickNote'), run: done(() => void window.paroh.quickNote.open()) },
      { id: 'shortcuts', group: 'Go to', label: withKeys('Keyboard shortcuts', 'shortcuts'), run: done(openShortcutSheet) },
      { id: 'voice', group: 'Create', label: 'Start or stop a voice note', run: done(onVoice) },
      { id: 'new-task', group: 'Create', label: 'Add a task', run: done(() => onNavigate({ name: 'todo' })) },
      { id: 'new-money', group: 'Create', label: 'Add money to take or give', run: done(() => onNavigate({ name: 'money' })) },
      ...(labs
        ? [
            { id: 'new-board', group: 'Create', label: 'Open boards', run: done(() => onNavigate({ name: 'boards' })) },
            { id: 'new-plan', group: 'Create', label: 'Plan the month', run: done(() => onNavigate({ name: 'planner' })) },
          ]
        : []),
      { id: 'ask', group: 'AI', label: 'Ask my notes', run: done(() => openAsk({ kind: 'ask' })) },
      { id: 'week', group: 'AI', label: 'Summarise this week', run: done(() => openAsk({ kind: 'week' })) },
      { id: 'prompt', group: 'Mind', label: 'Today’s healing prompt', run: done(() => onNavigate({ name: 'prompts' })) },
      { id: 'chapters', group: 'Mind', label: 'Look back at this month', run: done(() => onNavigate({ name: 'chapters' })) },
      { id: 'horizons', group: 'Mind', label: 'Life stories', run: done(() => onNavigate({ name: 'horizons' })) },
      { id: 'all-entries', group: 'Mind', label: 'All entries', run: done(() => onNavigate({ name: 'entries', query: '' })) },
      ...PALETTES.map((p) => ({ id: `palette-${p.id}`, group: 'Look', label: `Colour: ${p.label}`, run: done(() => setPalette(p.id)) })),
      ...TYPE_STYLES.map((t) => ({ id: `type-${t.id}`, group: 'Look', label: `Type: ${t.label}`, run: done(() => setTypeStyle(t.id)) })),
    ];
  }, [today, onClose, onNavigate, onVoice, openAsk, labs]);

  const q = query.trim().toLowerCase();
  const results: Command[] = useMemo(() => {
    const matched = q ? commands.filter((c) => `${c.label} ${c.group}`.toLowerCase().includes(q)) : commands;
    // Anything typed can also be searched for in the journal, so that option always comes first.
    return q
      ? [
          {
            id: 'search',
            group: 'Search',
            label: `Search your journal for “${query.trim()}”`,
            run: () => {
              onSearch(query.trim());
              onClose();
            },
          },
          ...matched,
        ]
      : matched;
  }, [q, query, commands, onSearch, onClose]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      results[active]?.run();
    }
  };

  return (
    <div className="palette-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search or jump to">
        <div className="palette-head">
          <Search size={18} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={inputRef}
            className="palette-input"
            placeholder="Type a tool, an action, a colour, or words to search…"
            aria-label="Search or jump to"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={results[active] ? `palette-${results[active].id}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKey}
          />
          <kbd className="kbd" aria-hidden="true">
            Esc
          </kbd>
        </div>
        <ul className="palette-list" id="palette-list" role="listbox" aria-label="Results" ref={listRef}>
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`palette-${c.id}`}
              role="option"
              aria-selected={i === active}
              data-index={i}
              className={`palette-item ${i === active ? 'on' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => c.run()}
            >
              <span className="palette-group">{c.group}</span>
              <CommandIcon id={c.id} />
              <span className="palette-label">{c.label}</span>
            </li>
          ))}
          {results.length === 0 && <li className="palette-empty">Nothing matches.</li>}
        </ul>
      </div>
    </div>
  );
}

function CommandIcon({ id }: { id: string }) {
  if (id === 'voice') return <Mic className="palette-icon" size={16} aria-hidden="true" />;
  if (id === 'new-entry') return <PenLine className="palette-icon" size={16} aria-hidden="true" />;
  const toolId = id.startsWith('go-') ? (id.slice(3) as keyof typeof TOOL_ICONS) : null;
  if (toolId && TOOL_ICONS[toolId]) {
    const Icon = TOOL_ICONS[toolId];
    return <Icon className="palette-icon" size={16} aria-hidden="true" />;
  }
  return <span className="palette-icon" aria-hidden="true" />;
}
