import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import type { PlanEvent } from '../../../shared/types/Planner';
import { fromEntryDate } from '../../domain/dates';
import { accentOf } from './calendarDays';

interface Props {
  /** The month at the top of the calendar now, "2026-12". */
  visible: string;
  today: string;
  events: PlanEvent[];
  /** Scrolls the calendar to a month. */
  onJump: (month: string) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The year down the side of the calendar: the year, then its twelve months one under the other. The
 * month you are looking at is marked as you scroll, and a click takes you to any month. The arrows
 * look at the year before or after without moving the calendar.
 */
export function YearRail({ visible, today, events, onJump }: Props) {
  const visibleYear = Number(visible.slice(0, 4));
  // The year looked at, which follows the calendar as it scrolls into another year.
  const [looked, setLooked] = useState({ from: visibleYear, year: visibleYear });
  const year = looked.from === visibleYear ? looked.year : visibleYear;
  const setYear = (next: (y: number) => number) => setLooked({ from: visibleYear, year: next(year) });

  const plansIn = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of events) count.set(e.start.slice(0, 7), (count.get(e.start.slice(0, 7)) ?? 0) + 1);
    return count;
  }, [events]);
  const thisMonth = today.slice(0, 7);

  return (
    <nav className="pz-rail" aria-label="Year and months">
      <div className="pz-rail-year">
        <button className="pz-icon" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button className="pz-rail-y" onClick={() => onJump(`${year}-01`)} title={`Go to January ${year}`}>
          {year}
        </button>
        <button className="pz-icon" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <ol className="pz-rail-months">
        {Array.from({ length: 12 }, (_, i) => {
          const month = `${year}-${pad(i + 1)}`;
          const name = fromEntryDate(`${month}-01`).toLocaleDateString(undefined, { month: 'long' });
          const plans = plansIn.get(month) ?? 0;
          return (
            <li key={month}>
              <button
                className={`pz-rail-m ${month === visible ? 'on' : ''} ${month === thisMonth ? 'now' : ''} ${month < thisMonth ? 'past' : ''}`}
                style={{ '--month': accentOf(month) } as CSSProperties}
                onClick={() => onJump(month)}
                aria-current={month === visible ? 'true' : undefined}
                aria-label={`${name} ${year}${plans ? `, ${plans} planned` : ''}${month === thisMonth ? ', this month' : ''}`}
              >
                <span className="pz-rail-bar" aria-hidden="true" />
                <span className="pz-rail-name">{name}</span>
                {plans > 0 && <span className="pz-rail-n">{plans}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {year !== Number(thisMonth.slice(0, 4)) && (
        <button className="pz-rail-today" onClick={() => onJump(thisMonth)}>
          Back to {fromEntryDate(`${thisMonth}-01`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
        </button>
      )}
    </nav>
  );
}
