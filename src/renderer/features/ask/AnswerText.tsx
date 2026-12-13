import { Fragment, type ReactNode } from 'react';

/**
 * A model's answer, drawn from plain text: paragraphs, bullet lists, `code` and **bold**, and [n]
 * citations as buttons that open the note they came from. No HTML from the model is ever rendered.
 */
export function AnswerText({ text, onCite, cited }: { text: string; onCite?: (n: number) => void; cited?: Set<number> }) {
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={`l${blocks.length}`}>{list}</ul>);
    list = [];
  };
  text.split('\n').forEach((line, i) => {
    const bullet = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      list.push(<li key={i}>{inline(bullet[1], onCite, cited)}</li>);
      return;
    }
    flush();
    if (line.trim()) blocks.push(<p key={i}>{inline(line, onCite, cited)}</p>);
  });
  flush();
  return <>{blocks}</>;
}

function inline(line: string, onCite?: (n: number) => void, cited?: Set<number>): ReactNode {
  const parts = line.split(/(\[\d{1,2}\]|`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => {
    const cite = /^\[(\d{1,2})\]$/.exec(p);
    if (cite) {
      const n = Number(cite[1]);
      // A number the answer made up (no such source) stays plain text.
      if (!onCite || (cited && !cited.has(n))) return <Fragment key={i}>{p}</Fragment>;
      return (
        <button key={i} className="ask-cite" aria-label={`Source ${n}`} onClick={() => onCite(n)}>
          {n}
        </button>
      );
    }
    if (/^`[^`]+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>;
    if (/^\*\*[^*]+\*\*$/.test(p)) return <b key={i}>{p.slice(2, -2)}</b>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}
