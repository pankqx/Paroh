import { ChevronRight, History, Languages, RotateCcw, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { addDays, formatShortDate } from '../../domain/dates';
import { wordsFor, type DailyWord } from '../../domain/dailyWords';

const SEEN_DAYS = 14;

/** Whether this window can read aloud (Electron and most browsers can; tests and some phones can't). */
function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
}

function speak(w: DailyWord): void {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  const say = new SpeechSynthesisUtterance(`${w.word}. ${w.meaning} For example: ${w.examples[0]}`);
  say.lang = 'en-US';
  say.rate = 0.95;
  window.speechSynthesis.speak(say);
}

/**
 * Daily English on Home: an everyday word and a Gen Z word, the same all day, new tomorrow. "Next" peeks at
 * another day's words without changing today's; Seen lists the last two weeks (worked out from the dates).
 */
export function DailyWordsCard({ today }: { today: string }) {
  // Days away from today: 0 is today, below 0 a day from the Seen list, above 0 a peek ahead.
  const [offset, setOffset] = useState(0);
  const [seenOpen, setSeenOpen] = useState(false);
  const shownDate = addDays(today, offset);
  const pair = wordsFor(shownDate);
  const voice = canSpeak();
  const seen = Array.from({ length: SEEN_DAYS }, (_, i) => wordsFor(addDays(today, -(i + 1))));
  const label = offset === 0 ? 'Today' : offset < 0 ? `From ${formatShortDate(shownDate)}` : 'A peek at another word';

  const block = (kind: string, w: DailyWord, id: string) => (
    <article className="words-block" aria-labelledby={id}>
      <div className="words-kind micro">{kind}</div>
      <div className="words-head">
        <h3 className="words-word" id={id}>
          {w.word}
        </h3>
        {voice && (
          <button type="button" className="icon-btn small" onClick={() => speak(w)} aria-label={`Read aloud: ${w.word}`} title="Read aloud">
            <Volume2 size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <p className="words-meaning">{w.meaning}</p>
      <ul className="words-examples">
        {w.examples.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </article>
  );

  return (
    <section className="card words-card" aria-labelledby="words-title">
      <div className="card-head">
        <div className="card-head-title">
          <span className="card-icon gold">
            <Languages size={16} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <h2 className="card-title" id="words-title">
            Daily English
          </h2>
          <span className="words-when small muted" aria-live="polite">
            {label}
          </span>
        </div>
        <div className="words-nav">
          {offset !== 0 && (
            <button type="button" className="chip-btn" onClick={() => setOffset(0)}>
              <RotateCcw size={13} aria-hidden="true" />
              Today
            </button>
          )}
          <button type="button" className="chip-btn" onClick={() => setOffset((o) => o + 1)} title="Peek at another word; today’s stay the same">
            Next
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="words-pair">
        {block('Word of the day', pair.everyday, 'words-everyday')}
        {block('Gen Z word', pair.genz, 'words-genz')}
      </div>
      <button type="button" className="link-btn words-seen-toggle" aria-expanded={seenOpen} aria-controls="words-seen" onClick={() => setSeenOpen((o) => !o)}>
        <History size={14} aria-hidden="true" />
        Seen in the last two weeks
      </button>
      {seenOpen && (
        <ol className="words-seen" id="words-seen">
          {seen.map((p, i) => (
            <li key={p.date}>
              <button type="button" className={`words-seen-item ${offset === -(i + 1) ? 'on' : ''}`} aria-current={offset === -(i + 1) ? 'true' : undefined} onClick={() => setOffset(-(i + 1))}>
                <span className="words-seen-date micro muted">{formatShortDate(p.date)}</span>
                <span className="words-seen-words">
                  {p.everyday.word} <span aria-hidden="true">·</span> <span className="muted">{p.genz.word}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
