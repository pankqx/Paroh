import { ArrowRight, Mic, NotebookPen, PenLine } from 'lucide-react';
import { openNewNote } from '../notepad/newNote';
import type { EntrySummary } from '../../../shared/types/Entry';
import type { Navigate } from '../../app/App';
import { fromEntryDate } from '../../domain/dates';
import { greeting, journalStreak } from '../../domain/journalStreak';
import { AudioLogsCard } from './AudioLogsCard';
import { HealingPromptCard } from '../healing/HealingPromptCard';
import { HabitsCard } from './HabitsCard';
import { HeroOpenerCard } from './HeroOpenerCard';
import { MiniCalendarCard } from './MiniCalendarCard';
import { MoodCheckInCard } from './MoodCheckInCard';
import { RecentEntriesRow } from './RecentEntriesRow';
import { TasksCard } from './TasksCard';
import { HomeTiles } from '../home/HomeTiles';
import { WeekOrbit } from '../home/WeekOrbit';

interface Props {
  today: string;
  entries: EntrySummary[];
  loadError: string | null;
  onOpenEntry: (date: string) => void;
  onEntriesChanged: () => void;
  onNavigate: Navigate;
  /** Starts or stops a voice note (the recorder lives in the app shell). */
  onVoice?: () => void;
}

export function CanvasPage({ today, entries, loadError, onOpenEntry, onEntriesChanged, onNavigate, onVoice }: Props) {
  const todayEntry = entries.find((e) => e.date === today);
  const d = fromEntryDate(today);
  const weekday = d.toLocaleDateString(undefined, { weekday: 'long' });
  const dayMonth = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const streak = journalStreak(
    entries.map((e) => e.date),
    today,
  );

  return (
    <div className="canvas stagger">
      <header className="home-hero">
        <div className="home-hero-text">
          <div className="page-kicker">{greeting(new Date().getHours())}</div>
          <h1 className="home-title">
            {weekday}, <span className="italic-accent">{dayMonth}</span>
          </h1>
          <p className="home-ask">What’s on your mind?</p>
          <div className="home-hero-actions">
            <button className="btn btn-primary btn-large" onClick={() => onOpenEntry(today)}>
              <PenLine size={17} strokeWidth={2} aria-hidden="true" />
              {todayEntry ? 'Keep writing today' : 'Write today’s entry'}
            </button>
            {onVoice && (
              <button className="btn btn-large" onClick={onVoice}>
                <Mic size={17} strokeWidth={2} aria-hidden="true" />
                Voice note
              </button>
            )}
            <button className="btn btn-large" onClick={() => void openNewNote(onNavigate)}>
              <NotebookPen size={17} strokeWidth={2} aria-hidden="true" />
              Quick note
            </button>
          </div>
        </div>
        <WeekOrbit today={today} entries={entries} streak={streak} />
      </header>
      {loadError && <div className="banner-error">Some entries could not be read: {loadError}</div>}
      <div className="canvas-grid">
        <HeroOpenerCard today={today} hasEntry={Boolean(todayEntry)} onWrite={() => onOpenEntry(today)} />
        <div className="canvas-stack">
          <MoodCheckInCard today={today} mood={todayEntry?.mood} onSaved={onEntriesChanged} />
          <HealingPromptCard
            today={today}
            entryDates={entries.map((e) => e.date)}
            onOpenEntry={onOpenEntry}
            onChanged={onEntriesChanged}
            onOpenPage={() => onNavigate({ name: 'prompts' })}
          />
        </div>
        <MiniCalendarCard today={today} entries={entries} onOpenEntry={onOpenEntry} />
      </div>
      <section className="home-section" aria-labelledby="recent-title">
        <div className="home-section-head">
          <h2 className="home-section-title" id="recent-title">
            Recent pages
          </h2>
          {entries.length > 0 && (
            <button className="link-btn" onClick={() => onNavigate({ name: 'entries', query: '' })}>
              All entries <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
        <RecentEntriesRow entries={entries} onOpenEntry={onOpenEntry} onWrite={() => onOpenEntry(today)} />
      </section>
      <HomeTiles today={today} onNavigate={onNavigate} />
      <div className="canvas-row">
        <HabitsCard today={today} onOpenPage={() => onNavigate({ name: 'habits' })} />
        <TasksCard today={today} onOpenPage={() => onNavigate({ name: 'todo' })} />
        <AudioLogsCard onOpenPage={() => onNavigate({ name: 'audio' })} />
      </div>
    </div>
  );
}
