import { ImagePlus, Search } from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import type { BoardItem } from '../../../shared/types/Board';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { ELEMENTS, LIBRARY_GROUPS, searchLibrary, TEMPLATES, TEXT_STYLES, type LibraryElement, type Template, type TextStyle } from './boardLibrary';
import { itemBounds, newId, unionBounds, type Point } from './boardModel';

/** The drag payload for something taken from the library and dropped on the board. */
export const LIBRARY_MIME = 'application/x-paroh-board';

export type LibraryMaker = (at: Point, today: string) => BoardItem[];

/** Finds what a drag from the library carried. */
export function libraryMaker(payload: string): LibraryMaker | null {
  try {
    const { kind, id } = JSON.parse(payload) as { kind: string; id: string };
    if (kind === 'element') return ELEMENTS.find((e) => e.id === id)?.make ?? null;
    if (kind === 'template') return TEMPLATES.find((t) => t.id === id)?.make ?? null;
    if (kind === 'text') return TEXT_STYLES.find((t) => t.id === id)?.make ?? null;
    if (kind === 'image' && /^media\/[\w./-]+$/.test(id) && !id.includes('..')) return (at) => [{ id: newId(), type: 'image', x: Math.round(at.x - 160), y: Math.round(at.y - 120), w: 320, h: 240, src: id }];
  } catch {
    // Not ours: a file or text dragged in from elsewhere.
  }
  return null;
}

const TABS = ['Elements', 'Templates', 'Text', 'Uploads'] as const;
type Tab = (typeof TABS)[number];

interface Props {
  /** Pictures already on this board, to place again. */
  pictures: { src: string; w: number; h: number }[];
  onAdd: (make: LibraryMaker) => void;
  onPickPictures: () => void;
  onDropFiles: (files: File[]) => void;
}

/** Elements, templates, text styles and uploads, Canva-style: click to place in the middle, or drag onto the board. */
export function BoardLibraryPanel({ pictures, onAdd, onPickPictures, onDropFiles }: Props) {
  const [tab, setTab] = useState<Tab>('Elements');
  const [query, setQuery] = useState('');
  const found = query.trim() ? searchLibrary(query) : null;
  const drag = (kind: string, id: string) => (e: DragEvent) => {
    e.dataTransfer.setData(LIBRARY_MIME, JSON.stringify({ kind, id }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const elements = (list: LibraryElement[]) =>
    LIBRARY_GROUPS.map((g) => {
      const items = list.filter((e) => e.group === g);
      if (!items.length) return null;
      return (
        <section key={g} className="lib-group">
          <h3 className="lib-head">{g}</h3>
          <div className="blib-grid">
            {items.map((e) => (
              <button key={e.id} className="lib-el" aria-label={`Add ${e.name.toLowerCase()}`} title={e.name} draggable onDragStart={drag('element', e.id)} onClick={() => onAdd(e.make)}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill={e.filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                  <path d={e.icon} />
                </svg>
              </button>
            ))}
          </div>
        </section>
      );
    });
  const templates = (list: Template[]) => (
    <div className="lib-templates">
      {list.map((t) => (
        <button key={t.id} className="lib-tpl" draggable onDragStart={drag('template', t.id)} onClick={() => onAdd(t.make)} aria-label={`Add the ${t.name} template`}>
          <TemplateThumb template={t} />
          <span className="lib-tpl-name">{t.name}</span>
          <span className="lib-tpl-hint">{t.hint}</span>
        </button>
      ))}
    </div>
  );
  const texts = (list: TextStyle[]) => (
    <div className="lib-texts">
      {list.map((t) => (
        <button key={t.id} className={`lib-text t-${t.id}`} draggable onDragStart={drag('text', t.id)} onClick={() => onAdd(t.make)}>
          {t.id === 'mono' ? 'MONO LABEL 01' : t.name}
        </button>
      ))}
    </div>
  );

  return (
    <aside className="board-library" aria-label="Library" onPointerDown={(e) => e.stopPropagation()}>
      <div className="lib-tabs" role="tablist" aria-label="Library">
        {TABS.map((t) => (
          <button key={t} role="tab" id={`lib-tab-${t}`} aria-controls="lib-panel" aria-selected={!found && tab === t} className={!found && tab === t ? 'on' : ''} onClick={() => (setTab(t), setQuery(''))}>
            {t}
          </button>
        ))}
      </div>
      <label className="lib-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" placeholder="Search shapes, templates, charts…" aria-label="Search the library" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="lib-body" id="lib-panel" role="tabpanel" aria-labelledby={found ? undefined : `lib-tab-${tab}`} aria-label={found ? 'Search results' : undefined}>
        {found ? (
          <>
            {elements(found.elements)}
            {found.templates.length > 0 && (
              <section className="lib-group">
                <h3 className="lib-head">Templates</h3>
                {templates(found.templates)}
              </section>
            )}
            {found.text.length > 0 && (
              <section className="lib-group">
                <h3 className="lib-head">Text</h3>
                {texts(found.text)}
              </section>
            )}
            {!found.elements.length && !found.templates.length && !found.text.length && <p className="lib-empty">Nothing called that. Try “arrow”, “chart” or “retro”.</p>}
          </>
        ) : tab === 'Elements' ? (
          elements(ELEMENTS)
        ) : tab === 'Templates' ? (
          templates(TEMPLATES)
        ) : tab === 'Text' ? (
          texts(TEXT_STYLES)
        ) : (
          <>
            <div
              className="lib-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onDropFiles(Array.from(e.dataTransfer.files));
              }}
            >
              <ImagePlus size={22} aria-hidden="true" />
              <span>Drop pictures here. They are copied into the media folder of your Paroh vault.</span>
              <button className="btn btn-small" onClick={onPickPictures}>
                Choose pictures
              </button>
            </div>
            {pictures.length > 0 && (
              <section className="lib-group">
                <h3 className="lib-head">On this board</h3>
                <div className="lib-pics">
                  {pictures.map((p) => (
                    <PictureTile key={p.src} src={p.src} onAdd={() => onAdd((at) => [{ id: newId(), type: 'image', x: Math.round(at.x - p.w / 2), y: Math.round(at.y - p.h / 2), w: p.w, h: p.h, src: p.src }])} onDragStart={drag('image', p.src)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function PictureTile({ src, onAdd, onDragStart }: { src: string; onAdd: () => void; onDragStart: (e: DragEvent) => void }) {
  const { url } = useMediaUrl(src);
  return (
    <button className="lib-pic" aria-label="Place this picture again" draggable onDragStart={onDragStart} onClick={onAdd}>
      {url && <img src={url} alt="" draggable={false} />}
    </button>
  );
}

/** A small map of what a template makes, drawn from the same items it would place. */
function TemplateThumb({ template }: { template: Template }) {
  const items = useMemo(() => template.make({ x: 0, y: 0 }, ''), [template]);
  const b = unionBounds(items);
  if (!b) return <span className="lib-tpl-thumb" />;
  const pad = Math.max(b.w, b.h) * 0.06;
  return (
    <svg className="lib-tpl-thumb" viewBox={`${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {items.map((i) => {
        if (i.type === 'connector') return <line key={i.id} x1={i.from.x} y1={i.from.y} x2={i.to.x} y2={i.to.y} className="tt-line" />;
        const r = itemBounds(i);
        if (i.type === 'text') return <rect key={i.id} x={r.x} y={r.y + r.h * 0.3} width={r.w * 0.7} height={r.h * 0.4} rx={4} className="tt-text" />;
        return <rect key={i.id} x={r.x} y={r.y} width={r.w} height={r.h} rx={i.type === 'shape' && (i.shape === 'pill' || i.shape === 'ellipse') ? r.h / 2 : 10} className={`tt-${i.type}`} style={i.type === 'sticky' || i.type === 'frame' || i.type === 'checklist' ? { fill: i.color } : undefined} />;
      })}
    </svg>
  );
}
