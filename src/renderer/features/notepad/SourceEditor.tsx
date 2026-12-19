import { useMemo } from 'react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  numbered: boolean;
  label?: string;
}

/**
 * The note as plain Markdown, like Joplin's editor. Line numbers count the lines of the file, and a long
 * line keeps one number however far it wraps: a copy of the text sits under the textarea with the same
 * font and width, one row per line, and the numbers hang beside those rows.
 */
export function SourceEditor({ value, onChange, numbered, label = 'Markdown source' }: Props) {
  const lines = useMemo(() => value.split('\n'), [value]);
  return (
    <div className={`np-source ${numbered ? 'numbered' : ''}`}>
      <div className="np-source-rows" aria-hidden="true">
        {lines.map((line, i) => (
          <div key={i} className="np-source-row" data-n={i + 1}>
            {/* A space keeps an empty line one row tall. */}
            {line || ' '}
          </div>
        ))}
      </div>
      <textarea className="np-source-text" aria-label={label} spellCheck value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
