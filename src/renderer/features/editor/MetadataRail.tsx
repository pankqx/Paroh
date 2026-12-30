import { Trash2 } from 'lucide-react';
import type { Mood } from '../../../shared/types/Mood';
import type { Backlink } from '../../../shared/types/Search';
import { formatShortDate } from '../../domain/dates';

interface Props {
  /** Kept for callers; mood and tags now live under the title (EntryMeta.tsx). */
  mood?: Mood;
  tags: string[];
  words: number;
  minutes: number;
  backlinks?: Backlink[];
  onOpenEntry?: (date: string) => void;
  onMood: (mood: Mood) => void;
  onTags: (tags: string[]) => void;
  onDelete?: () => void;
}

/**
 * The quiet line at the foot of an entry: words, where it is kept, the days that link here and Delete.
 * Mood and tags moved up under the title, where you see them as you write.
 */
export function MetadataRail({ words, backlinks = [], onOpenEntry, onDelete }: Props) {
  return (
    <aside className="metadata-rail" aria-label="Entry details">
      <span className="rail-words">
        {words} {words === 1 ? 'word' : 'words'}
      </span>
      <span className="dot-sep" aria-hidden="true" />
      <span>Private, saved as Markdown in your journal folder</span>
      {backlinks.length > 0 && (
        <span className="rail-links">
          <span className="dot-sep" aria-hidden="true" />
          Linked from{' '}
          {backlinks.map((b, i) => (
            <span key={b.date}>
              {i > 0 && ', '}
              <button className="link-btn" onClick={() => onOpenEntry?.(b.date)} title={formatShortDate(b.date)}>
                {b.title || formatShortDate(b.date)}
              </button>
            </span>
          ))}
        </span>
      )}
      {onDelete && (
        <button className="rail-delete" onClick={onDelete}>
          <Trash2 size={14} aria-hidden="true" />
          Delete entry
        </button>
      )}
    </aside>
  );
}
