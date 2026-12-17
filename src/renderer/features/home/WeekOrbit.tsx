import type { EntrySummary } from '../../../shared/types/Entry';
import { fromEntryDate, toEntryDate } from '../../domain/dates';

interface Props {
  today: string;
  entries: EntrySummary[];
  streak: number;
}

interface Dot {
  x: number;
  y: number;
  r: number;
  on: boolean;
  tint: string;
}

/**
 * "Your writing in orbit": three dotted rings around the P-Dot. The inner ring is the last seven days,
 * the middle ring this month, the outer ring the twelve months of this year. A filled dot is a day
 * (or month) you wrote. The same numbers are spelled out underneath for screen readers and quick reading.
 */
export function WeekOrbit({ today, entries, streak }: Props) {
  const dates = new Set(entries.map((e) => e.date));
  const t = fromEntryDate(today);
  const week: boolean[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(t);
    d.setDate(t.getDate() - i);
    week.push(dates.has(toEntryDate(d)));
  }
  const daysInMonth = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  const month: boolean[] = [];
  for (let day = 1; day <= daysInMonth; day++) month.push(dates.has(`${today.slice(0, 8)}${String(day).padStart(2, '0')}`));
  const year: boolean[] = [];
  for (let m = 1; m <= 12; m++) year.push(entries.some((e) => e.date.slice(0, 7) === `${today.slice(0, 4)}-${String(m).padStart(2, '0')}`));

  const ring = (values: boolean[], radius: number, r: number, tint: string, start: number): Dot[] =>
    values.map((on, i) => {
      const a = start + (i / values.length) * Math.PI * 2;
      return { x: 150 + radius * Math.cos(a), y: 150 + radius * Math.sin(a), r, on, tint };
    });
  const dots = [...ring(week, 58, 5, 'var(--tint-today)', -Math.PI / 2), ...ring(month, 94, 3.2, 'var(--tint-journal)', -Math.PI / 2), ...ring(year, 128, 5.5, 'var(--tint-pages)', -Math.PI / 2)];

  const weekCount = week.filter(Boolean).length;
  const monthCount = month.filter(Boolean).length;
  const label = `${weekCount} of the last 7 days written, ${monthCount} days this month, ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} in all, ${streak}-day streak.`;
  return (
    <figure className="orbit">
      <svg className="orbit-art" viewBox="0 0 300 300" role="img" aria-label={label}>
        <g className="orbit-rings" fill="none" strokeWidth="1.2" strokeDasharray="1 7" strokeLinecap="round">
          <circle cx="150" cy="150" r="58" />
          <circle cx="150" cy="150" r="94" />
          <circle cx="150" cy="150" r="128" />
        </g>
        {dots.map((d, i) => (
          <circle key={i} className={`orbit-dot ${d.on ? 'on' : ''}`} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={d.r} style={{ fill: d.on ? d.tint : undefined, animationDelay: `${(i % 9) * 0.5}s` }} />
        ))}
        <rect x="132" y="132" width="36" height="36" rx="10" fill="#eaf4ec" />
        <circle cx="152" cy="146" r="8" fill="#0f3b2d" />
        <rect x="144" y="146" width="5.4" height="14" rx="2.7" fill="#0f3b2d" />
      </svg>
      <figcaption className="orbit-legend">
        <span>
          <i style={{ background: 'var(--tint-today)' }} aria-hidden="true" />
          {weekCount}/7 this week
        </span>
        <span>
          <i style={{ background: 'var(--tint-journal)' }} aria-hidden="true" />
          {monthCount} this month
        </span>
        <span>
          <i style={{ background: 'var(--tint-pages)' }} aria-hidden="true" />
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'} in all
        </span>
        <span>{streak}-day streak</span>
      </figcaption>
    </figure>
  );
}
