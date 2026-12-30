import { PenLine } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { EntrySummary } from '../../../shared/types/Entry';
import { MOOD_EMOJI } from '../../components/MoodSelector';
import { gradientCss } from '../../domain/covers';
import { formatLongDate } from '../../domain/dates';
import { groupByMonth, onThisDay, yearsAgoLabel, yearsOf } from '../../domain/timeline';
import { useMediaUrl } from '../../hooks/useMediaUrl';

interface Props {
  today: string;
  entries: EntrySummary[];
  onOpenEntry: (date: string) => void;
}

/** Months shown before "Show earlier", so a long journal opens quickly. */
const PAGE = 6;

/** The journal as a story: newest first, month by month, with what happened on this day in earlier years. */
export function TimelinePage({ today, entries, onOpenEntry }: Props) {
  const [year, setYear] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const years = useMemo(() => yearsOf(entries), [entries]);
  const months = useMemo(() => groupByMonth(year ? entries.filter((e) => e.date.startsWith(year)) : entries), [entries, year]);
  const memories = useMemo(() => onThisDay(entries, today), [entries, today]);
  const wroteToday = entries.some((e) => e.date === today);

  if (entries.length === 0) {
    return (
      <div className="page journal-timeline">
        <div className="timeline-empty">
          <h1 className="page-title">Your story starts today</h1>
          <p className="muted">Every entry you write lands here, month by month.</p>
          <button className="btn btn-primary" onClick={() => onOpenEntry(today)}>
            <PenLine size={16} aria-hidden="true" /> Write today
          </button>
        </div>
      </div>
    );
  }

  const pickYear = (y: string | null) => {
    setYear(y);
    setShown(PAGE);
  };

  return (
    <div className="page journal-timeline">
      <div className="page-head">
        <h1 className="page-title">Timeline</h1>
        <div className="page-head-actions">
          <span className="muted micro">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
          </span>
          {!wroteToday && (
            <button className="btn" onClick={() => onOpenEntry(today)}>
              <PenLine size={16} aria-hidden="true" /> Write today
            </button>
          )}
        </div>
      </div>

      {memories.length > 0 && (
        <section className="tl-memories" aria-label="On this day">
          <h2 className="tl-label">On this day</h2>
          <div className="tl-memory-row">
            {memories.map(({ entry, yearsAgo }) => (
              <button key={entry.date} className="tl-memory" onClick={() => onOpenEntry(entry.date)}>
                <span className="tl-memory-when">{yearsAgoLabel(yearsAgo)}</span>
                <span className="tl-memory-title">
                  {entry.mood && <span aria-hidden="true">{MOOD_EMOJI[entry.mood]} </span>}
                  {entry.title || 'Untitled'}
                </span>
                {entry.excerpt && <span className="tl-memory-text">{entry.excerpt}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {years.length > 1 && (
        <div className="tl-years" role="group" aria-label="Year">
          <button className={`tl-year ${year === null ? 'on' : ''}`} aria-pressed={year === null} onClick={() => pickYear(null)}>
            All
          </button>
          {years.map((y) => (
            <button key={y} className={`tl-year ${year === y ? 'on' : ''}`} aria-pressed={year === y} onClick={() => pickYear(y)}>
              {y}
            </button>
          ))}
        </div>
      )}

      {months.slice(0, shown).map((m) => (
        <section key={m.month} className="tl-month" aria-label={monthLabel(m.month)}>
          <h2 className="tl-label">{monthLabel(m.month)}</h2>
          <ol className="tl-list">
            {m.entries.map((e) => (
              <li key={e.date}>
                <EntryCard entry={e} onOpen={() => onOpenEntry(e.date)} />
              </li>
            ))}
          </ol>
        </section>
      ))}

      {months.length > shown && (
        <button className="btn tl-more" onClick={() => setShown((n) => n + PAGE)}>
          Show earlier
        </button>
      )}
    </div>
  );
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function EntryCard({ entry, onOpen }: { entry: EntrySummary; onOpen: () => void }) {
  const gradient = gradientCss(entry.cover);
  const photo = entry.cover && !gradient ? entry.cover : undefined;
  const { url } = useMediaUrl(photo);
  const background = gradient ?? (url ? `center / cover no-repeat url("${url}")` : undefined);
  const day = Number(entry.date.slice(8));
  return (
    <button className="tl-card" onClick={onOpen} aria-label={`${formatLongDate(entry.date)}: ${entry.title || 'Untitled'}`}>
      <span className="tl-day" aria-hidden="true">
        <span className="tl-day-num">{day}</span>
        <span className="tl-day-name">{new Date(entry.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span>
      </span>
      <span className="tl-body">
        <span className="tl-title">
          {entry.mood && <span aria-hidden="true">{MOOD_EMOJI[entry.mood]} </span>}
          {entry.title || 'Untitled'}
        </span>
        {entry.excerpt && <span className="tl-excerpt">{entry.excerpt}</span>}
        {entry.tags.length > 0 && (
          <span className="tl-tags">
            {entry.tags.slice(0, 4).map((t) => (
              <span key={t} className="tl-tag">
                #{t}
              </span>
            ))}
          </span>
        )}
      </span>
      {background && <span className="tl-cover" style={{ background }} aria-hidden="true" />}
    </button>
  );
}
