import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { emptyEntry } from '../../../shared/types/Entry';
import { countWords, joinDraft } from '../../domain/livingSky';
import type { SkyApi } from './LivingSky';

interface Props {
  today: string;
  /** Shown in the page's corner: which page of the journal this is. */
  pageNumber: number;
  /** The long date written at the top of the page. */
  longDate: string;
  placeholder: string;
  /** The sky's controls, for the sparks that rise as words are typed. */
  sky: () => SkyApi | null;
  onWords: (words: number) => void;
  onSaved: () => void;
  onOpenEntry: (date: string) => void;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/** How long after the last key Home saves what was written. */
const SAVE_AFTER_MS = 1500;

/**
 * A sheet of ruled paper on Home where today's page begins. What is typed here is added to the end of
 * today's journal entry (never in place of what is already there) and saved about 1.5 seconds after
 * typing stops, and again when Home is left. Each word sends a few sparks up into the sky.
 */
export function WritingPage({ today, pageNumber, longDate, placeholder, sky, onWords, onSaved, onOpenEntry }: Props) {
  const [draft, setDraft] = useState('');
  const [base, setBase] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  // The latest values for the save that runs on a timer or when Home is left.
  const latest = useRef({ draft, base, saved: '' });
  useEffect(() => {
    latest.current.draft = draft;
    latest.current.base = base;
  }, [draft, base]);

  useEffect(() => {
    let gone = false;
    void window.paroh.entries.load(today).then((r) => {
      if (gone) return;
      if (r.ok) setBase(r.value?.body ?? '');
      else setError(r.error);
    });
    return () => {
      gone = true;
    };
  }, [today]);

  const save = async (): Promise<boolean> => {
    const { draft: text, base: before, saved } = latest.current;
    if (before === null || text === saved) return true;
    setState('saving');
    // Read today's entry again first, so a mood or anything else saved meanwhile is kept.
    const loaded = await window.paroh.entries.load(today);
    if (!loaded.ok) {
      setState('error');
      setError(loaded.error);
      return false;
    }
    const entry = loaded.value ?? emptyEntry(today);
    const result = await window.paroh.entries.save({ ...entry, body: joinDraft(before, text) });
    if (!result.ok) {
      setState('error');
      setError(result.error);
      return false;
    }
    latest.current.saved = text;
    setState('saved');
    setError(null);
    onSaved();
    return true;
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => {
    if (draft === latest.current.saved) return;
    const t = window.setTimeout(() => void saveRef.current(), SAVE_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [draft]);
  // Leaving Home saves what is left, so nothing typed is lost.
  useEffect(() => () => void saveRef.current(), []);

  const onInput = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.currentTarget.value;
    setDraft(text);
    onWords(countWords(text));
    const box = e.currentTarget.getBoundingClientRect();
    const host = e.currentTarget.closest('.home3-night')?.getBoundingClientRect();
    if (host && host.width && host.height) sky()?.sparks((box.left - host.left) / host.width, (box.top - host.top) / host.height - 0.02, box.width / host.width);
  };

  const openFull = async () => {
    if (await save()) onOpenEntry(today);
  };

  const words = countWords(draft);
  const already = base ? countWords(base) : 0;
  const status =
    state === 'error'
      ? `Not saved: ${error ?? 'something went wrong'}`
      : state === 'saving'
        ? 'Saving…'
        : state === 'saved'
          ? `Saved to today’s page · ${words} ${words === 1 ? 'word' : 'words'}`
          : already
            ? `Today’s page has ${already} words already. What you write here is added after them.`
            : 'Every word you write becomes a spark in the sky';

  return (
    <div className="home3-paper-stack">
      <span className="home3-paper-under is-back" aria-hidden="true" />
      <span className="home3-paper-under" aria-hidden="true" />
      <article className="home3-paper">
        <header className="home3-paper-head">
          <span className="home3-paper-date">{longDate}</span>
          <span className="home3-paper-number">Page {pageNumber}</span>
        </header>
        <label htmlFor="home-page" className="visually-hidden">
          Today’s page
        </label>
        <textarea
          id="home-page"
          ref={area}
          className="home3-paper-text"
          value={draft}
          onChange={onInput}
          placeholder={placeholder}
          spellCheck
          disabled={base === null && error === null}
        />
        <footer className="home3-paper-foot">
          <span className={`home3-paper-status ${state === 'error' ? 'is-error' : ''}`} role="status">
            {status}
          </span>
          <button type="button" className="home3-paper-open" onClick={() => void openFull()}>
            Open the full page <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </footer>
      </article>
    </div>
  );
}
