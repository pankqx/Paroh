import { ArrowRight, Mic, NotebookPen, PenLine, Waypoints } from 'lucide-react';
import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { openNewNote } from '../notepad/newNote';
import type { EntrySummary } from '../../../shared/types/Entry';
import type { Navigate } from '../../app/App';
import { fromEntryDate } from '../../domain/dates';
import { greeting, journalStreak } from '../../domain/journalStreak';
import { HabitsCard } from './HabitsCard';
import { MoodCheckInCard } from './MoodCheckInCard';
import { RecentEntriesRow } from './RecentEntriesRow';
import { TasksCard } from './TasksCard';
import { WeekOrbit } from '../home/WeekOrbit';
import { HomeAurora } from '../home/HomeAurora';
import { DailyWordsCard } from '../home/DailyWordsCard';
import { StickyField } from '../home/StickyField';
import { BrandMark } from '../../components/BrandMark';
import { useHomeNotes, useHomeWords } from '../../app/devicePrefs';

/** Set once Home has been seen this session, so the brand moment plays only on the first visit. */
const ARRIVED_KEY = 'paroh.home.arrived';

function hasArrived(): boolean {
  try {
    return sessionStorage.getItem(ARRIVED_KEY) === '1';
  } catch {
    return true;
  }
}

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
  const showWords = useHomeWords();
  const showNotes = useHomeNotes();
  // Read before the first paint; marked as seen after it, so a strict-mode double render still plays it once.
  const [arriving] = useState(() => !hasArrived());
  useEffect(() => {
    try {
      sessionStorage.setItem(ARRIVED_KEY, '1');
    } catch {
      // Without session storage the brand moment simply plays again next time.
    }
  }, []);
  const d = fromEntryDate(today);
  const weekday = d.toLocaleDateString(undefined, { weekday: 'long' });
  const dayMonth = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const streak = journalStreak(
    entries.map((e) => e.date),
    today,
  );

  // A light that follows the pointer across the sky, set as two CSS variables (no re-render).
  const onPointer = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', `${((e.clientX - r.left) / r.width) * 100}%`);
    e.currentTarget.style.setProperty('--py', `${((e.clientY - r.top) / r.height) * 100}%`);
  };

  return (
    <div className="canvas home2">
      {/* The sky: the theme's colours drifting like light through water, the day in large type, one way in. */}
      <header className="home2-sky" onPointerMove={onPointer}>
        <HomeAurora />
        {showNotes && <StickyField className="in-sky" count={14} columns={5} seed={7} arriving={arriving} />}
        <div className="home2-glow" aria-hidden="true" />
        <div className="home2-hero">
          <div className="home2-greet">
            <span className={`home2-brand ${arriving ? 'is-arriving' : ''}`}>
              <BrandMark size={20} />
              <span className="home2-brand-word">Paroh</span>
            </span>
            <span className="home2-greet-dot" aria-hidden="true">
              ·
            </span>
            <span>{greeting(new Date().getHours())}</span>
          </div>
          <h1 className="home2-date">
            <span className="home2-weekday">{weekday}</span>
            <span className="home2-day">{dayMonth}</span>
          </h1>
          <button className="home2-ask" onClick={() => onOpenEntry(today)}>
            <PenLine size={18} strokeWidth={1.9} aria-hidden="true" />
            <span>{todayEntry ? 'Keep writing today’s page' : 'What’s on your mind?'}</span>
          </button>
          <div className="home2-actions">
            {onVoice && (
              <button className="home2-pill" onClick={onVoice}>
                <Mic size={15} strokeWidth={2} aria-hidden="true" />
                Speak
              </button>
            )}
            <button className="home2-pill" onClick={() => void openNewNote(onNavigate)}>
              <NotebookPen size={15} strokeWidth={2} aria-hidden="true" />
              Quick note
            </button>
            <button className="home2-pill" onClick={() => onNavigate({ name: 'notepad' })}>
              <Waypoints size={15} strokeWidth={2} aria-hidden="true" />
              Your notes
            </button>
          </div>
          <div className="home2-mood">
            <MoodCheckInCard today={today} mood={todayEntry?.mood} onSaved={onEntriesChanged} />
          </div>
        </div>
        <div className="home2-orbit">
          <WeekOrbit today={today} entries={entries} streak={streak} />
        </div>
      </header>
      {/* Below the sky, only today: tasks, habits, and the last pages you wrote, with the notes floating behind. */}
      <div className="home2-below">
        {showNotes && <StickyField className="on-page" count={26} columns={6} seed={23} arriving={arriving} />}
        {loadError && <div className="banner-error">Some entries could not be read: {loadError}</div>}
        <div className="home2-today">
          <TasksCard today={today} onOpenPage={() => onNavigate({ name: 'todo' })} />
          <HabitsCard today={today} onOpenPage={() => onNavigate({ name: 'habits' })} />
        </div>
        {/* A word and a Gen Z word for the day; Settings → Home can hide it. */}
        {showWords && <DailyWordsCard today={today} />}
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
      </div>
    </div>
  );
}
