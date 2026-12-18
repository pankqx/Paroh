import type { Navigate, View } from './App';
import { SECTIONS, tool, toolOf } from './navigation';

/** Tabs for tools that hold more than one page: Today (write, prompt), Journal (timeline, calendar, entries), Look back. */
export function SectionTabs({ view, today, onNavigate }: { view: View; today: string; onNavigate: Navigate }) {
  const id = toolOf(view, today);
  const sections = SECTIONS[id];
  if (!sections) return null;
  return (
    <nav className="section-tabs" aria-label={`${tool(id).label} sections`}>
      {sections.map((s) => {
        const on = s.matches(view, today);
        return (
          <button key={s.label} className={`section-tab ${on ? 'on' : ''}`} aria-current={on ? 'page' : undefined} onClick={() => onNavigate(s.open(today))}>
            {s.label}
          </button>
        );
      })}
    </nav>
  );
}
