import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { Navigate } from '../../app/App';
import { useLabs } from '../../app/devicePrefs';
import { isLab, TOOLS, type ToolId } from '../../app/navigation';
import { TOOL_ICONS, tintVar } from '../../app/toolIcons';
import { reelOffset } from '../../domain/livingSky';

/** One line on each card: what the place is for, in a sentence. */
const LINES: Partial<Record<ToolId, string>> = {
  today: 'One question, one breath, one honest page.',
  journal: 'Every day you wrote, as pages to wander through.',
  notepad: 'Class notes, ideas and lists that link to each other.',
  planner: 'Your months and years, planned and remembered.',
  tasks: 'What matters today, without the guilt of everything else.',
  habits: 'Small rings that fill as you show up for yourself.',
  money: 'Where it went, gently, with no red numbers shouting.',
  audio: 'Speak when typing is too much. Paroh writes it down.',
  lookback: 'Your months as chapters, your life as a story.',
  boards: 'A big canvas for pinning thoughts side by side.',
  library: 'Everything you saved, in one quiet shelf.',
};
const ORDER: ToolId[] = ['today', 'journal', 'notepad', 'tasks', 'habits', 'planner', 'money', 'audio', 'lookback', 'boards', 'library'];

interface Props {
  today: string;
  onNavigate: Navigate;
}

/**
 * Everything in Paroh as big glowing cards in a sliding reel under the writing page. The card in the
 * middle is lit; the ones beside it lean away. Arrows, the dots, the arrow keys or a swipe move it, and
 * the middle card opens its place.
 */
export function FeatureReel({ today, onNavigate }: Props) {
  const labs = useLabs();
  const tools = ORDER.map((id) => TOOLS.find((t) => t.id === id)!).filter((t) => labs || !isLab(t.id));
  const [active, setActive] = useState(0);
  const down = useRef<number | null>(null);
  const swiped = useRef(false);
  const n = tools.length;
  const go = (d: number) => setActive((a) => (a + d + n) % n);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  };
  const onDown = (e: PointerEvent) => {
    down.current = e.clientX;
    swiped.current = false;
  };
  const onUp = (e: PointerEvent) => {
    if (down.current === null) return;
    const dx = e.clientX - down.current;
    down.current = null;
    if (Math.abs(dx) > 60) {
      swiped.current = true;
      go(dx < 0 ? 1 : -1);
    }
  };

  return (
    <section className="home3-reel" aria-labelledby="reel-title" onKeyDown={onKey} onPointerDown={onDown} onPointerUp={onUp}>
      <h2 id="reel-title" className="home3-reel-title">
        Everything in Paroh
      </h2>
      <div className="home3-reel-stage">
        {tools.map((t, i) => {
          const d = reelOffset(i, active, n);
          const ad = Math.abs(d);
          const Icon = TOOL_ICONS[t.id];
          const style = {
            '--tint': tintVar(t.id),
            transform: d === 0 ? 'none' : `translateX(${Math.sign(d) * (250 + (ad - 1) * 150)}px) translateZ(${-ad * 140}px) rotateY(${-Math.sign(d) * Math.min(ad, 3) * 22}deg)`,
            opacity: ad > 3 ? 0 : ad === 3 ? 0.6 : 1,
            zIndex: 100 - ad,
          } as CSSProperties;
          return (
            <button
              key={t.id}
              type="button"
              className={`home3-card ${d === 0 ? 'is-front' : ''}`}
              style={style}
              tabIndex={ad > 3 ? -1 : 0}
              aria-hidden={ad > 3 ? true : undefined}
              aria-label={d === 0 ? `Open ${t.label}` : `Show ${t.label}`}
              onClick={() => {
                if (swiped.current) {
                  swiped.current = false;
                  return;
                }
                if (d === 0) onNavigate(t.open(today));
                else setActive(i);
              }}
            >
              <span className="home3-card-glow" aria-hidden="true" />
              <Icon className="home3-card-icon" size={112} strokeWidth={1.1} aria-hidden="true" />
              <span className="home3-card-text">
                <span className="home3-card-name">{t.label}</span>
                <span className="home3-card-line">{LINES[t.id]}</span>
                {d === 0 && <span className="home3-card-open">Open {t.label} →</span>}
              </span>
            </button>
          );
        })}
        <button type="button" className="home3-reel-arrow is-prev" aria-label="Previous" onClick={() => go(-1)}>
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <button type="button" className="home3-reel-arrow is-next" aria-label="Next" onClick={() => go(1)}>
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="home3-reel-dots">
        {tools.map((t, i) => (
          <button key={t.id} type="button" className={`home3-dot ${i === active ? 'is-on' : ''}`} aria-label={`Show ${t.label}`} aria-current={i === active ? 'true' : undefined} onClick={() => setActive(i)}>
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
