import { X } from 'lucide-react';
import { useEffect, useRef, type RefObject } from 'react';
import { OLLAMA_FEATURES, type AiFeatureId } from '../../shared/aiFeatures';
import { CompactAppearance } from '../components/AppearancePicker';
import { LocalModelsPanel } from '../features/settings/AiFeatureDetails';
import { AiFeatureRow, ReminderField, useSettingsView } from '../features/settings/SettingRows';
import { ROOM_SETTINGS } from './roomSettingsMenu';
import type { ToolId } from './navigation';

interface Props {
  room: Exclude<ToolId, 'settings'>;
  label: string;
  /** A switch to bring into view and highlight when the panel opens. */
  focus?: AiFeatureId;
  /** The gear, which keeps the panel open when clicked again (it toggles instead). */
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  onOpenAll: () => void;
}

/**
 * The gear's panel: the settings that change how this room works, the look of the app, and a way to
 * every other setting. The same switches and downloads as in Settings; changes show in both at once.
 */
export function RoomSettings({ room, label, focus, anchor, onClose, onOpenAll }: Props) {
  const [settings, load] = useSettingsView();
  const panel = useRef<HTMLDivElement>(null);
  const mobile = window.paroh.platform === 'mobile';
  const spec = ROOM_SETTINGS[room];
  // On the phone, AI features and the reminder live in the desktop app. A switch asked for from somewhere
  // else in the room (Ask Paroh opens anywhere) is shown first even if it isn't one of the room's own.
  const features = mobile ? [] : focus && !spec.features.includes(focus) ? [focus, ...spec.features] : spec.features;
  const reminder = !mobile && spec.reminder;
  const showModels = features.some((id) => OLLAMA_FEATURES.includes(id) && settings?.aiFeatures[id] === true);

  // Esc or a click anywhere else closes it; focus goes back to the gear.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
      anchor.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown);
    };
  }, [anchor, onClose]);

  // Opening moves focus into the panel; a switch asked for by name is brought into view and highlighted.
  useEffect(() => {
    const root = panel.current;
    if (!root) return;
    const row = focus ? root.querySelector<HTMLElement>(`[data-feature="${focus}"]`) : null;
    if (row) {
      row.scrollIntoView?.({ block: 'nearest' });
      row.classList.add('flash');
      row.querySelector<HTMLElement>('input')?.focus();
      const t = window.setTimeout(() => row.classList.remove('flash'), 1600);
      return () => window.clearTimeout(t);
    }
    root.querySelector<HTMLElement>('h2')?.focus();
  }, [focus]);

  return (
    <div className="room-settings" role="dialog" aria-labelledby="room-settings-title" ref={panel}>
      <div className="room-settings-head">
        <h2 id="room-settings-title" tabIndex={-1}>
          {label} settings
        </h2>
        <button
          className="icon-btn small"
          aria-label="Close"
          onClick={() => {
            onClose();
            anchor.current?.focus();
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      {features.length > 0 && (
        <ul className="ai-list">
          {features.map((id) => (
            <AiFeatureRow key={id} id={id} settings={settings} onChanged={() => void load()} />
          ))}
        </ul>
      )}
      {showModels && (
        <details className="room-settings-models">
          <summary>Models on this laptop</summary>
          <LocalModelsPanel />
        </details>
      )}
      {reminder && (
        <section className="room-settings-part" aria-labelledby="room-reminder">
          <h3 className="ai-name" id="room-reminder">
            Daily reminder
          </h3>
          <ReminderField settings={settings} onChanged={() => void load()} />
        </section>
      )}
      {spec.note && features.length === 0 && !reminder && <p className="small muted">{spec.note}</p>}

      <section className="room-settings-part" aria-labelledby="room-look">
        <h3 className="ai-name" id="room-look">
          Look
        </h3>
        <CompactAppearance />
      </section>

      <button className="btn room-settings-all" onClick={onOpenAll}>
        All settings
      </button>
    </div>
  );
}
