import { PALETTES, TYPE_STYLES, useAppearance } from '../app/theme';

/** The full appearance chooser in Settings: six colour palettes and three type styles, each with a preview. */
export function AppearancePicker() {
  const { palette, type, setPalette, setTypeStyle } = useAppearance();
  return (
    <div className="appearance">
      <div className="palette-grid" role="radiogroup" aria-label="Colour theme">
        {PALETTES.map((p) => (
          <button key={p.id} role="radio" aria-checked={palette === p.id} className={`palette-card ${palette === p.id ? 'on' : ''}`} style={{ background: p.swatch[0], color: p.swatch[1] }} onClick={() => setPalette(p.id)}>
            <span className="palette-card-accent" style={{ background: p.swatch[2] }} aria-hidden="true" />
            <span className="palette-card-name">{p.label}</span>
            <span className="palette-card-desc">{p.description}</span>
          </button>
        ))}
      </div>
      <div className="type-grid" role="radiogroup" aria-label="Type style">
        {TYPE_STYLES.map((t) => (
          <button key={t.id} role="radio" aria-checked={type === t.id} className={`type-card ${type === t.id ? 'on' : ''}`} onClick={() => setTypeStyle(t.id)}>
            <span className="type-card-sample" style={{ fontFamily: t.sample }} aria-hidden="true">
              Aa
            </span>
            <span className="type-card-name">{t.label}</span>
            <span className="type-card-desc">{t.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
