/** A free canvas, stored as `<vault>/boards/<id>.json`. Coordinates are board units (1 = 1px at 100%). */
export interface Board {
  schema_version: 1;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Background pattern: dotted paper, plain, or lined grid. */
  paper?: 'dots' | 'plain' | 'grid';
  /** Paper colour: the app's theme, black ink on white, or white ink on black. Older boards have none (theme). */
  tone?: BoardTone;
  items: BoardItem[];
}

export type BoardTone = 'theme' | 'bw' | 'night';

export interface BoardSummary {
  id: string;
  title: string;
  updatedAt: string;
  itemCount: number;
  /** A few boxes for the thumbnail on the boards list. */
  preview: { type: BoardItem['type']; x: number; y: number; w: number; h: number; color?: string }[];
}

interface Base {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Stacking order is array order; rotation in degrees for stickies' hand-placed look. */
  rotate?: number;
  /** A locked item can be selected but not moved, resized, edited or deleted. */
  locked?: boolean;
  /** Items with the same group id are selected and moved together. */
  group?: string;
}

export type ShapeKind = 'rect' | 'ellipse' | 'diamond' | 'triangle' | 'hexagon' | 'star' | 'pill' | 'bubble';
export type StickerKind = 'spark' | 'check' | 'heart' | 'flag';
export type ChartKind = 'bar' | 'line' | 'donut' | 'progress';
export type ConnectorStyle = 'straight' | 'curve' | 'elbow';

/** One end of a connector: stuck to an item when `id` is set, otherwise a free point. `x`/`y` is where it last was. */
export interface ConnectorEnd {
  id?: string;
  x: number;
  y: number;
}

export type BoardItem =
  | (Base & { type: 'sticky'; color: string; text: string; bold?: boolean; votes?: number })
  | (Base & { type: 'text'; color: string; text: string; size: number; serif?: boolean; mono?: boolean; bold?: boolean })
  | (Base & {
      type: 'shape';
      shape: ShapeKind;
      /** A paper colour, `ink` for a solid ink fill, or `none`. */
      fill: string;
      stroke: string;
      text: string;
      dash?: boolean;
      bold?: boolean;
      votes?: number;
      /** A node of a mind map: Tab adds a child, Enter a sibling. */
      mind?: boolean;
    })
  | (Base & { type: 'draw'; color: string; width: number; points: number[] })
  /** The older free arrow. New boards use connectors. */
  | (Base & { type: 'arrow'; color: string; /** End point relative to x,y. */ dx: number; dy: number })
  | (Base & { type: 'connector'; from: ConnectorEnd; to: ConnectorEnd; style: ConnectorStyle; head: 'none' | 'end' | 'both'; color: string; dash?: boolean; label?: string })
  | (Base & { type: 'image'; src: string })
  | (Base & { type: 'checklist'; title: string; color: string; entries: { text: string; done: boolean }[] })
  | (Base & { type: 'frame'; title: string; color: string })
  | (Base & { type: 'sticker'; icon: StickerKind; color: string })
  | (Base & {
      type: 'chart';
      kind: ChartKind;
      title: string;
      values: number[];
      labels: string[];
      color: string;
      /** `notes` counts notes made on each of the last seven days, read when the board opens. */
      source?: 'manual' | 'notes';
    })
  | (Base & { type: 'table'; cells: string[][] })
  | (Base & { type: 'comment'; text: string; done?: boolean })
  | (Base & { type: 'timer'; seconds: number });

export type BoardItemType = BoardItem['type'];
