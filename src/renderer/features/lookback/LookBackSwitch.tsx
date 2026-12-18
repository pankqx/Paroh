/** Look back is one place with two ways in: the month just lived, and the longer life stories. */
export type LookBackPart = 'chapters' | 'horizons';

export const LOOK_BACK_PARTS: readonly { id: LookBackPart; label: string }[] = [
  { id: 'chapters', label: 'Month' },
  { id: 'horizons', label: 'Life stories' },
];

export function LookBackSwitch({ value, onChange }: { value: LookBackPart; onChange: (part: LookBackPart) => void }) {
  return (
    <div className="segmented look-back-switch" role="group" aria-label="Look back at">
      {LOOK_BACK_PARTS.map((p) => (
        <button key={p.id} className={`seg-btn ${value === p.id ? 'on' : ''}`} aria-pressed={value === p.id} onClick={() => value !== p.id && onChange(p.id)}>
          {p.label}
        </button>
      ))}
    </div>
  );
}
