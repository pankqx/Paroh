import { ArrowRight, ChevronDown, Mic, NotebookPen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { openNewNote } from '../notepad/newNote';
import type { EntrySummary } from '../../../shared/types/Entry';
import type { Navigate } from '../../app/App';
import { fromEntryDate } from '../../domain/dates';
import { greeting } from '../../domain/journalStreak';
import { HabitsCard } from './HabitsCard';
import { MoodCheckInCard } from './MoodCheckInCard';
import { RecentEntriesRow } from './RecentEntriesRow';
import { TasksCard } from './TasksCard';
import { LivingSky, type SkyApi } from '../home/LivingSky';
import { WritingPage } from '../home/WritingPage';
import { FeatureReel } from '../home/FeatureReel';
import { lineFor, pickSky, sceneName, skyLine, type SkyChoice, type SkyScene } from '../../domain/livingSky';
import { DailyWordsCard } from '../home/DailyWordsCard';
import { BrandMark } from '../../components/BrandMark';
import { useHomeWords } from '../../app/devicePrefs';

/** Set once Home has been seen this session, so the brand moment plays only on the first visit. */
const ARRIVED_KEY = 'paroh.home.arrived';

const SKY_KEY = 'paroh.home.sky';

/** Last visit's sky, so this one can be different. */
function lastSky(): { scene: SkyScene; paletteIndex: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(SKY_KEY) ?? 'null') as { scene?: SkyScene; paletteIndex?: number } | null;
    return v && typeof v.scene === 'string' && typeof v.paletteIndex === 'number' ? { scene: v.scene, paletteIndex: v.paletteIndex } : null;
  } catch {
    return null;
  }
}

function rememberSky(c: SkyChoice): void {
  try {
    localStorage.setItem(SKY_KEY, JSON.stringify({ scene: c.scene, paletteIndex: c.paletteIndex }));
  } catch {
    // Without storage the next sky is simply random.
  }
}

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

  // A new sky on every visit, never the same as the last one.
  const [sky] = useState(() => {
    const choice = pickSky(Math.random(), document.documentElement.dataset.theme === 'light', lastSky());
    rememberSky(choice);
    return choice;
  });
  const [words, setWords] = useState(0);
  const skyApi = useRef<SkyApi | null>(null);
  const onSkyApi = useCallback((api: SkyApi | null) => {
    skyApi.current = api;
  }, []);
  const getSky = useCallback(() => skyApi.current, []);
  // A click on the sky (not on a control) bursts into sparks where it landed.
  const onSkyClick = (e: ReactMouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button, textarea, a, input')) return;
    const r = e.currentTarget.getBoundingClientRect();
    skyApi.current?.burst((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };

  const longDate = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const line = lineFor(today);
  const monthDays = entries.filter((e) => e.date.slice(0, 7) === today.slice(0, 7)).length;
  const pageNumber = entries.length + (todayEntry ? 0 : 1);
  const placeholder = todayEntry ? 'Keep going. What else is on your mind?' : 'What is on your mind today? Start anywhere.';
  const big = `${weekday}, ${dayMonth}`;

  return (
    <div className="canvas home2 home3">
      {/* The night: a new sky every visit, the day in large type, and a sheet of paper to write on. */}
      <section className="home3-night" aria-label="Today" onClick={onSkyClick}>
        <LivingSky choice={sky} words={words} monthDays={monthDays} onApi={onSkyApi} />
        <div className="home3-top">
          <span className={`home2-brand ${arriving ? 'is-arriving' : ''}`}>
            <BrandMark size={20} />
            <span className="home2-brand-word">Paroh</span>
          </span>
          <span className="home3-skyline" aria-live="polite">
            {sceneName(sky.scene)} · {skyLine(words)}
          </span>
        </div>
        <p className="home3-greet">{greeting(new Date().getHours())}</p>
        <h1 className="home3-date" aria-label={big}>
          {Array.from(big).map((ch, i) => (
            <span key={i} className="home3-letter" aria-hidden="true" style={{ animationDelay: `${0.1 + i * 0.035}s` }}>
              {ch === ' ' ? '\u00a0' : ch}
            </span>
          ))}
        </h1>
        <p className="home3-line">
          “{line.text}” <span className="home3-line-by">· {line.by}</span>
        </p>
        <WritingPage
          today={today}
          pageNumber={pageNumber}
          longDate={longDate}
          placeholder={placeholder}
          sky={getSky}
          onWords={setWords}
          onSaved={onEntriesChanged}
          onOpenEntry={onOpenEntry}
        />
        <div className="home3-under">
          <div className="home2-mood home3-mood">
            <MoodCheckInCard today={today} mood={todayEntry?.mood} onSaved={onEntriesChanged} />
          </div>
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
            <button className="home2-pill" onClick={() => document.getElementById('reel-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />
              Everything else
            </button>
          </div>
        </div>
      </section>
      <FeatureReel today={today} onNavigate={onNavigate} />
      {/* Below the sky, only today: tasks, habits, and the last pages you wrote, with the notes floating behind. */}
      <div className="home2-below">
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
