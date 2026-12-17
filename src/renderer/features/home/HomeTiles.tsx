import { Eye, EyeOff } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { Navigate } from '../../app/App';
import { isLab, tool, type ToolId } from '../../app/navigation';
import { useLabs } from '../../app/devicePrefs';
import { TOOL_ICONS, tintVar } from '../../app/toolIcons';

const TILES: { id: ToolId; note: string }[] = [
  { id: 'journal', note: 'Calendar and every entry' },
  { id: 'habits', note: 'Small things, every day' },
  { id: 'audio', note: 'Voice notes, transcribed here' },
  { id: 'lookback', note: 'Chapters and horizons' },
  { id: 'notepad', note: 'Quick notes, typed or spoken' },
  { id: 'pages', note: 'Docs, wikis and databases' },
  { id: 'boards', note: 'Map ideas out' },
  { id: 'planner', note: 'Months and years' },
  { id: 'tasks', note: 'What needs doing' },
  { id: 'library', note: 'Everything, one search' },
];

const KEY = 'paroh.home.hidden';

/** A per-device choice, like the palette. */
function readHidden(): ToolId[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is ToolId => TILES.some((t) => t.id === x)) : [];
  } catch {
    return [];
  }
}

function saveHidden(ids: ToolId[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Not saved, but the change still holds until Paroh closes.
  }
}

/** "Everything else": one small tinted tile per tool. Edit Home hides the ones you never use. */
export function HomeTiles({ today, onNavigate }: { today: string; onNavigate: Navigate }) {
  const [hidden, setHidden] = useState<ToolId[]>(readHidden);
  const [editing, setEditing] = useState(false);
  const update = (ids: ToolId[]) => {
    setHidden(ids);
    saveHidden(ids);
  };
  const labs = useLabs();
  const visible = TILES.filter((t) => !hidden.includes(t.id) && (labs || !isLab(t.id)));
  return (
    <section className="home-section" aria-labelledby="tiles-title">
      <div className="home-section-head">
        <h2 className="home-section-title" id="tiles-title">
          Everything else
        </h2>
        <button className={`btn btn-small ${editing ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={editing} onClick={() => setEditing((e) => !e)}>
          {editing ? 'Done' : 'Edit Home'}
        </button>
      </div>
      <ul className="home-tiles">
        {visible.map(({ id, note }) => {
          const Icon = TOOL_ICONS[id];
          const name = tool(id).label;
          return (
            <li key={id} className="home-tile-wrap" style={{ '--tint': tintVar(id) } as CSSProperties}>
              <button className="home-tile" onClick={() => onNavigate(tool(id).open(today))}>
                <span className="home-tile-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.8} />
                </span>
                <span className="home-tile-text">
                  <span className="home-tile-name">{name}</span>
                  <span className="home-tile-note">{note}</span>
                </span>
              </button>
              {editing && (
                <button className="home-tile-hide icon-btn" aria-label={`Hide ${name}`} onClick={() => update([...hidden, id])}>
                  <EyeOff size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {hidden.some((id) => labs || !isLab(id)) && (
        <p className="home-hidden small muted">
          Hidden: {hidden.filter((id) => labs || !isLab(id)).map((id) => tool(id).label).join(', ')}
          <button className="link-btn" onClick={() => update([])}>
            <Eye size={14} aria-hidden="true" /> Show all
          </button>
        </p>
      )}
    </section>
  );
}
