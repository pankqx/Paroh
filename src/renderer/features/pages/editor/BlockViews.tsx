import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react';
import { BookOpen, FileText, Globe, LayoutDashboard, NotebookPen } from 'lucide-react';
import { useState } from 'react';
import { DatabaseView } from '../database/DatabaseView';
import { usePagesEnv } from '../pagesContext';

/** A database living on the page. Which view is showing is saved with the page. */
export function DatabaseBlockView({ node, updateAttributes }: ReactNodeViewProps) {
  return (
    <NodeViewWrapper className="pg-db-block" contentEditable={false}>
      <DatabaseView id={node.attrs.id as string} viewId={(node.attrs.view as string) || null} onViewChange={(view) => updateAttributes({ view })} />
    </NodeViewWrapper>
  );
}

/** A card for a sub-page or a linked page; its title follows the page when it is renamed. */
export function PageLinkView({ node, selected }: ReactNodeViewProps) {
  const env = usePagesEnv();
  const id = node.attrs.id as string;
  const page = env.pages.find((p) => p.id === id);
  const title = page ? page.title || 'Untitled' : (node.attrs.title as string) || 'Untitled';
  const gone = !page || !!page.trashedAt;
  return (
    <NodeViewWrapper className={`pg-card ${selected ? 'selected' : ''} ${gone ? 'gone' : ''}`} contentEditable={false}>
      <button type="button" className="pg-card-btn" onClick={(e) => !gone && env.openPage(id, e.ctrlKey || e.metaKey ? 'tab' : 'here')} disabled={gone}>
        <span className="pg-card-icon" style={{ background: `var(--tint-${page?.tint ?? 'pages'})` }} aria-hidden="true">
          <FileText size={15} />
        </span>
        <span className="pg-card-title">{title}</span>
        <span className="pg-card-hint">{gone ? (page?.trashedAt ? 'In the trash' : 'Page not found') : 'Page'}</span>
      </button>
    </NodeViewWrapper>
  );
}

const EMBED_LABEL = { board: 'Board', note: 'Note', entry: 'Journal', web: 'Link' } as const;

/** A board, note, journal day or web link as a card. A web link opens in your browser; nothing is fetched. */
export function EmbedView({ node, updateAttributes, selected, editor }: ReactNodeViewProps) {
  const env = usePagesEnv();
  const kind = node.attrs.kind as keyof typeof EMBED_LABEL;
  const ref = node.attrs.ref as string;
  const [draft, setDraft] = useState('');
  const known = kind === 'board' ? env.boards.find((b) => b.id === ref)?.title : kind === 'note' ? env.notes.find((n) => n.id === ref)?.title : undefined;
  const title = known || (node.attrs.title as string) || (kind === 'web' ? hostOf(ref) : ref) || 'Untitled';
  const Icon = kind === 'board' ? LayoutDashboard : kind === 'note' ? NotebookPen : kind === 'entry' ? BookOpen : Globe;

  if (kind === 'web' && !ref)
    return (
      <NodeViewWrapper className="pg-card editing" contentEditable={false}>
        <form
          className="pg-card-form"
          onSubmit={(e) => {
            e.preventDefault();
            const url = draft.trim().replace(/^(?!https?:\/\/)/i, 'https://');
            if (/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) updateAttributes({ ref: url, title: hostOf(url) });
          }}
        >
          <Globe size={16} aria-hidden="true" />
          <input aria-label="Web address" placeholder="Paste a link and press Enter" value={draft} onChange={(e) => setDraft(e.target.value)} readOnly={!editor.isEditable} autoFocus />
        </form>
      </NodeViewWrapper>
    );

  const open = () => {
    if (kind === 'board') env.openBoard(ref);
    else if (kind === 'note') env.openNote(ref);
    else if (kind === 'entry') env.openEntry(ref);
    else window.open(ref, '_blank', 'noopener');
  };
  return (
    <NodeViewWrapper className={`pg-card embed-${kind} ${selected ? 'selected' : ''}`} contentEditable={false}>
      <button type="button" className="pg-card-btn" onClick={open}>
        <span className="pg-card-icon" style={{ background: `var(--tint-${kind === 'board' ? 'boards' : kind === 'note' ? 'notepad' : kind === 'entry' ? 'journal' : 'library'})` }} aria-hidden="true">
          <Icon size={15} />
        </span>
        <span className="pg-card-title">{title}</span>
        <span className="pg-card-hint">{kind === 'web' ? hostOf(ref) : EMBED_LABEL[kind]}</span>
      </button>
    </NodeViewWrapper>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
