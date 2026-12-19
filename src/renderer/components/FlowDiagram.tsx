import { useMemo } from 'react';
import { flowSvg } from '../../shared/flowDiagram';

/**
 * A flow diagram drawn from its text (see shared/flowDiagram.ts). The SVG is built only from escaped
 * text, so it is safe to set as markup.
 */
export function FlowDiagram({ source, title = 'Flow diagram', emptyText = 'Type boxes and arrows, like: Idea -> Plan -> Build' }: { source: string; title?: string; emptyText?: string }) {
  const { svg, empty } = useMemo(() => flowSvg(source, title), [source, title]);
  if (empty) return <div className="np-flow-pic empty">{emptyText}</div>;
  return <div className="np-flow-pic" dangerouslySetInnerHTML={{ __html: svg }} />;
}
