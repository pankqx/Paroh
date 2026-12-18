import { Type } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LEADING_RANGE, PAGE_FONTS, PAGE_PAPERS, PAGE_WIDTHS, SIZE_RANGE, resetPageStyle, setPageStyle, usePageStyle, type PageStyle } from './pageStyle';

/** "Page": width, paper, font, size, spacing, focus and typewriter, for this device. */
export function PageStyleMenu() {
  const style = usePageStyle();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return (
    <div className="page-style" ref={ref}>
      <button className={`btn btn-small page-style-btn ${open ? 'on' : ''}`} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} title="Page width, paper, font and spacing">
        <Type size={15} aria-hidden="true" />
        Page
      </button>
      {open && (
        <div className="page-style-pop" role="dialog" aria-label="Page style">
          <Choice label="Width" value={style.width} options={PAGE_WIDTHS} onPick={(width) => setPageStyle({ width })} />
          <Choice label="Paper" value={style.paper} options={PAGE_PAPERS} onPick={(paper) => setPageStyle({ paper })} />
          <Choice label="Font" value={style.font} options={PAGE_FONTS} onPick={(font) => setPageStyle({ font })} fontPreview />
          <Slider label="Size" value={style.size} min={SIZE_RANGE.min} max={SIZE_RANGE.max} step={1} shown={`${style.size}px`} onChange={(size) => setPageStyle({ size })} />
          <Slider label="Spacing" value={style.leading} min={LEADING_RANGE.min} max={LEADING_RANGE.max} step={0.05} shown={style.leading.toFixed(2)} onChange={(leading) => setPageStyle({ leading })} />
          <Toggle label="Focus" desc="Dims everything but the paragraph you are writing." on={style.focus} onChange={(focus) => setPageStyle({ focus })} />
          <Toggle label="Typewriter" desc="Keeps the line you are writing in the middle of the window." on={style.typewriter} onChange={(typewriter) => setPageStyle({ typewriter })} />
          <button className="link-btn page-style-reset" onClick={resetPageStyle}>
            Back to the default
          </button>
        </div>
      )}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onPick, fontPreview }: { label: string; value: T; options: readonly { id: T; label: string; family?: string }[]; onPick: (v: T) => void; fontPreview?: boolean }) {
  return (
    <div className="ps-row">
      <span className="ps-label" id={`ps-${label}`}>
        {label}
      </span>
      <div className="segmented ps-seg" role="radiogroup" aria-labelledby={`ps-${label}`}>
        {options.map((o) => (
          <button key={o.id} role="radio" aria-checked={value === o.id} className={`seg-btn ${value === o.id ? 'on' : ''}`} style={fontPreview && o.family ? { fontFamily: o.family } : undefined} onClick={() => onPick(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, shown, onChange }: { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void }) {
  return (
    <label className="ps-row">
      <span className="ps-label">{label}</span>
      <input type="range" className="ps-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="ps-value">{shown}</span>
    </label>
  );
}

function Toggle({ label, desc, on, onChange }: { label: string; desc: string; on: PageStyle['focus']; onChange: (v: boolean) => void }) {
  return (
    <label className="ps-toggle switch-label">
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="ps-toggle-name">{label}</span>
        <span className="ps-toggle-desc">{desc}</span>
      </span>
    </label>
  );
}
