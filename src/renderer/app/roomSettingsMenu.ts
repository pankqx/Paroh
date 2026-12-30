// Named roomSettingsMenu (not roomSettings) so it never clashes with RoomSettings.tsx on Windows, where file names ignore case.
import type { AiFeatureId } from '../../shared/aiFeatures';
import type { ToolId } from './navigation';

/** What the gear in the top bar shows for one room: the settings that change how that room works. */
export interface RoomSettingsSpec {
  /** AI switches that belong to this room, with their downloads and setup. */
  features: AiFeatureId[];
  /** The daily reminder, for the rooms where you write the day. */
  reminder?: boolean;
  /** A line shown when the room has nothing of its own to set. */
  note?: string;
}

/** The look (theme and type) is shown in every room's panel; it applies everywhere. */
export const ROOM_SETTINGS: Record<Exclude<ToolId, 'settings'>, RoomSettingsSpec> = {
  home: { features: [], reminder: true },
  today: { features: ['transcription'], reminder: true },
  journal: { features: ['transcription'], reminder: true },
  habits: { features: [], note: 'Habits have nothing else to set. Each habit’s own colour and days are on its card.' },
  audio: { features: ['transcription'] },
  lookback: { features: ['editors-note'] },
  notepad: { features: ['transcription', 'read-aloud'] },
  pages: { features: [], note: 'Pages have nothing else to set. Text size, paper and width are under Page style above each page.' },
  boards: { features: [], note: 'Boards have nothing else to set yet.' },
  planner: { features: [], note: 'The Planner has nothing else to set yet.' },
  tasks: { features: [], note: 'Tasks have nothing else to set yet.' },
  money: { features: [], note: 'Pick the currency sign at the top of the Money page. Amounts never change when you switch it.' },
  library: { features: [], note: 'The Library has nothing else to set yet.' },
};

/** Fired on `window` to open the gear panel, for example from the Notepad's "Set up dictation". */
export const OPEN_ROOM_SETTINGS = 'paroh:open-room-settings';

export interface OpenRoomSettingsDetail {
  /** A switch to bring into view and highlight. */
  focus?: AiFeatureId;
}

export function openRoomSettings(detail: OpenRoomSettingsDetail = {}): void {
  window.dispatchEvent(new CustomEvent<OpenRoomSettingsDetail>(OPEN_ROOM_SETTINGS, { detail }));
}
