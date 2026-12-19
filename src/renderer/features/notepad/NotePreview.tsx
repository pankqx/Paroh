import { isListType, olNumber } from '../../../shared/noteBlocks';
import type { Block } from '../../../shared/types/Note';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { FlowDiagram } from '../../components/FlowDiagram';

/** The finished note beside its Markdown, in Split view: read only, drawn the way Live shows it. */
export function NotePreview({ blocks }: { blocks: readonly Block[] }) {
  if (!blocks.some((b) => b.text.trim() || b.type === 'media' || b.type === 'flow' || b.type === 'board')) return <p className="np-preview-empty muted">The finished note shows here as you type.</p>;
  return (
    <div className="np-preview np-editor">
      {blocks.map((b, i) => (
        <PreviewBlock key={b.id} block={b} number={b.type === 'ol' ? olNumber(blocks, i) : 0} />
      ))}
    </div>
  );
}

function PreviewBlock({ block: b, number }: { block: Block; number: number }) {
  if (b.type === 'media') return <PreviewMedia src={b.src ?? ''} caption={b.text} />;
  if (b.type === 'flow')
    return (
      <figure className="np-flow">
        <FlowDiagram source={b.src ?? ''} title={b.text || 'Flow diagram'} />
        {b.text && <figcaption className="small muted">{b.text}</figcaption>}
      </figure>
    );
  if (b.type === 'board')
    return (
      <figure className="np-board">
        <span className="np-board-open">
          <span className="np-board-icon" aria-hidden="true">
            ▦
          </span>
          <span className="np-board-label">Board</span>
          <span className="np-board-hint">{b.text}</span>
        </span>
      </figure>
    );
  const mark = b.type === 'ol' ? `${number}.` : b.type === 'ul' ? '•' : b.type === 'quote' ? '“' : null;
  return (
    <div className={`np-blk t-${b.type} ${b.type === 'todo' && b.checked ? 'done' : ''}`}>
      {b.type === 'todo' && <span className="np-tick" data-checked={b.checked ? 'true' : 'false'} role="img" aria-label={b.checked ? 'Done' : 'Not done'} />}
      {mark && isListType(b.type) && (
        <span className="np-mk" aria-hidden="true">
          {mark}
        </span>
      )}
      {b.type === 'quote' && (
        <span className="np-mk" aria-hidden="true">
          {mark}
        </span>
      )}
      <span className="np-txt">{b.ai ? `✦ ${b.text}` : b.text}</span>
    </div>
  );
}

function PreviewMedia({ src, caption }: { src: string; caption: string }) {
  const { url, error } = useMediaUrl(src);
  const video = /\.(mp4|webm|mov|m4v)$/i.test(src);
  return (
    <figure className="np-preview-media">
      {error ? <span className="small muted">{error}</span> : url && (video ? <video src={url} controls /> : <img src={url} alt={caption} />)}
      {caption && <figcaption className="small muted">{caption}</figcaption>}
    </figure>
  );
}
