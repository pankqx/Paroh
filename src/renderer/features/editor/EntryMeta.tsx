import { Plus, SmilePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MOODS, type Mood } from '../../../shared/types/Mood';
import { MOOD_EMOJI } from '../../components/MoodSelector';

const LABEL: Record<Mood, string> = { low: 'Low', sad: 'Sad', meh: 'Meh', ok: 'Ok', good: 'Good' };

/** The mood under the title: the face you picked, or a quiet "Mood"; a click shows the five faces. */
export function MoodPick({ mood, onMood }: { mood?: Mood; onMood: (mood: Mood) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false));
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return (
    <span className="meta-mood" ref={box}>
      <button className={`meta-chip ${mood ? 'set' : 'empty'}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label={mood ? `Mood: ${LABEL[mood]}. Change` : 'Add a mood'}>
        {mood ? <span aria-hidden="true">{MOOD_EMOJI[mood]}</span> : <SmilePlus size={14} aria-hidden="true" />}
        <span>{mood ? LABEL[mood] : 'Mood'}</span>
      </button>
      {open && (
        <span className="meta-mood-pop" role="radiogroup" aria-label="Mood">
          {MOODS.map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mood === m}
              className={`meta-face ${mood === m ? 'on' : ''}`}
              title={LABEL[m]}
              aria-label={LABEL[m]}
              onClick={() => {
                onMood(m);
                setOpen(false);
              }}
            >
              <span aria-hidden="true">{MOOD_EMOJI[m]}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** Tags under the title: each one with a small ×, then "+ Tag", which turns into a box while you type. */
export function TagPick({ tags, onTags }: { tags: string[]; onTags: (tags: string[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  function add() {
    const tag = draft.trim().toLowerCase().replace(/^#/, '');
    setDraft('');
    if (tag && !tags.includes(tag)) onTags([...tags, tag]);
  }
  return (
    <>
      {tags.map((t) => (
        <span key={t} className="byline-tag meta-tag">
          #{t}
          <button className="meta-tag-x" aria-label={`Remove tag ${t}`} onClick={() => onTags(tags.filter((x) => x !== t))}>
            <X size={11} aria-hidden="true" />
          </button>
        </span>
      ))}
      {adding ? (
        <input
          className="meta-tag-input"
          autoFocus
          aria-label="New tag"
          placeholder="tag"
          value={draft}
          maxLength={40}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              setDraft('');
              setAdding(false);
            }
          }}
          onBlur={() => (add(), setAdding(false))}
        />
      ) : (
        <button className="meta-chip empty" onClick={() => setAdding(true)} aria-label="Add a tag">
          <Plus size={13} aria-hidden="true" />
          <span>Tag</span>
        </button>
      )}
    </>
  );
}
