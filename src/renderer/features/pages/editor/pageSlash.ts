import { Extension, type Editor, type Range } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion from '@tiptap/suggestion';
import { renderSuggestion } from '../../editor/tiptap-extensions/renderSuggestion';
import type { SuggestionItem } from '../../editor/tiptap-extensions/SuggestionList';
import { FLOW_EXAMPLE } from '../../../../shared/flowDiagram';

/** What the block menu needs from the page around it. */
export interface SlashContext {
  newDatabase: () => Promise<{ id: string } | null>;
  newSubPage: () => Promise<{ id: string; title: string } | null>;
  /** Opens a page made by newSubPage once its card is on this page. */
  openSubPage: (id: string) => void;
  databases: () => { id: string; title: string }[];
  boards: () => { id: string; title: string }[];
  /** Makes a new board to link from the page. */
  newBoard?: () => Promise<{ id: string; title: string } | null>;
  notes: () => { id: string; title: string }[];
  /** Photos and videos from the computer, kept in this page's own media folder. */
  pickImage: () => void;
  /** Takes a photo or video with the camera, kept the same way. */
  openCamera: () => void;
}

interface SlashItem extends SuggestionItem {
  keywords?: string;
  run: (editor: Editor, range: Range) => unknown;
}

const clear = (e: Editor, r: Range) => e.chain().focus().deleteRange(r);

function baseItems(ctx: SlashContext): SlashItem[] {
  return [
    { id: 'p', label: 'Text', hint: 'plain', run: (e, r) => clear(e, r).setParagraph().run() },
    { id: 'h1', label: 'Heading 1', hint: '#', run: (e, r) => clear(e, r).setHeading({ level: 1 }).run() },
    { id: 'h2', label: 'Heading 2', hint: '##', run: (e, r) => clear(e, r).setHeading({ level: 2 }).run() },
    { id: 'h3', label: 'Heading 3', hint: '###', run: (e, r) => clear(e, r).setHeading({ level: 3 }).run() },
    { id: 'todo', label: 'To-do list', hint: '[ ]', keywords: 'checklist task checkbox', run: (e, r) => clear(e, r).toggleTaskList().run() },
    { id: 'ul', label: 'Bullet list', hint: '-', run: (e, r) => clear(e, r).toggleBulletList().run() },
    { id: 'ol', label: 'Numbered list', hint: '1.', run: (e, r) => clear(e, r).toggleOrderedList().run() },
    { id: 'toggle', label: 'Toggle', hint: '▸', keywords: 'details fold collapse', run: (e, r) => clear(e, r).setToggle().run() },
    { id: 'callout', label: 'Callout', hint: '✦', keywords: 'note tip warning box', run: (e, r) => clear(e, r).setCallout('tip').run() },
    { id: 'quote', label: 'Quote', hint: '>', run: (e, r) => clear(e, r).toggleBlockquote().run() },
    { id: 'hr', label: 'Divider', hint: '---', keywords: 'line rule', run: (e, r) => clear(e, r).setHorizontalRule().run() },
    { id: 'code', label: 'Code', hint: '```', run: (e, r) => clear(e, r).toggleCodeBlock().run() },
    { id: 'flow', label: 'Flow diagram', hint: 'A -> B', keywords: 'chart flowchart arrows boxes diagram process', run: (e, r) => clear(e, r).insertContent({ type: 'codeBlock', attrs: { language: 'flow' }, content: [{ type: 'text', text: FLOW_EXAMPLE }] }).run() },
    { id: 'newboard', label: 'Board', hint: 'new, linked here', keywords: 'whiteboard canvas draw embed board', run: (e, r) => newBoard(e, r, ctx) },
    ...ctx.boards().slice(0, 3).map((b) => ({ id: `qboard:${b.id}`, label: `Board · ${b.title || 'Untitled'}`, hint: 'link', keywords: 'embed board whiteboard link', run: (e: Editor, r: Range) => clear(e, r).insertEmbed('board', b.id, b.title).run() })),
    { id: 'table', label: 'Table', hint: '3 × 3', keywords: 'grid rows columns', run: (e, r) => clear(e, r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    { id: 'db', label: 'Database', hint: 'board · table · calendar · gallery', keywords: 'kanban tasks list', run: (e, r) => newDatabase(e, r, ctx) },
    { id: 'math', label: 'Math', hint: '$x$', keywords: 'formula latex equation', run: (e, r) => clear(e, r).insertMath('').run() },
    { id: 'mathblock', label: 'Math block', hint: '$$', keywords: 'formula latex equation', run: (e, r) => clear(e, r).insertMathBlock('').run() },
    { id: 'col2', label: '2 columns', hint: '◫', keywords: 'columns layout side', run: (e, r) => clear(e, r).insertColumns(2).run() },
    { id: 'col3', label: '3 columns', hint: '▥', keywords: 'columns layout side', run: (e, r) => clear(e, r).insertColumns(3).run() },
    {
      id: 'image',
      label: 'Photo or video',
      hint: 'from this computer',
      keywords: 'image picture photo video upload',
      run: (e, r) => {
        clear(e, r).run();
        ctx.pickImage();
      },
    },
    {
      id: 'camera',
      label: 'Camera',
      hint: 'take a photo or video',
      keywords: 'webcam selfie photo video record',
      run: (e, r) => {
        clear(e, r).run();
        ctx.openCamera();
      },
    },
    { id: 'page', label: 'Page', hint: 'a page inside this one', keywords: 'subpage child new', run: (e, r) => newSubPage(e, r, ctx) },
    { id: 'link', label: 'Link to page', hint: '[[', keywords: 'wikilink mention', run: (e, r) => clear(e, r).insertContent('[[').run() },
    { id: 'web', label: 'Web link', hint: 'card', keywords: 'embed url bookmark', run: (e, r) => clear(e, r).insertEmbed('web', '', '').run() },
  ];
}

async function newDatabase(e: Editor, r: Range, ctx: SlashContext) {
  clear(e, r).run();
  const db = await ctx.newDatabase();
  if (db) e.chain().focus().insertDatabase(db.id).run();
}

async function newBoard(e: Editor, r: Range, ctx: SlashContext) {
  clear(e, r).run();
  const board = await ctx.newBoard?.();
  if (board) e.chain().focus().insertEmbed('board', board.id, board.title).run();
}

async function newSubPage(e: Editor, r: Range, ctx: SlashContext) {
  clear(e, r).run();
  const page = await ctx.newSubPage();
  if (!page) return;
  e.chain().focus().insertPageLink(page.id, page.title).run();
  ctx.openSubPage(page.id);
}

/** Things that only exist once you have them: databases to link, boards and notes to embed. */
function linkedItems(ctx: SlashContext): SlashItem[] {
  return [
    ...ctx.databases().map((d) => ({ id: `ldb:${d.id}`, label: `Linked database · ${d.title || 'Untitled'}`, hint: 'database', keywords: 'database linked', run: (e: Editor, r: Range) => clear(e, r).insertDatabase(d.id).run() })),
    ...ctx.boards().map((b) => ({ id: `board:${b.id}`, label: `Board · ${b.title || 'Untitled'}`, hint: 'embed', keywords: 'embed board', run: (e: Editor, r: Range) => clear(e, r).insertEmbed('board', b.id, b.title).run() })),
    ...ctx.notes().map((n) => ({ id: `note:${n.id}`, label: `Note · ${n.title || 'Untitled'}`, hint: 'embed', keywords: 'embed note notepad', run: (e: Editor, r: Range) => clear(e, r).insertEmbed('note', n.id, n.title).run() })),
  ];
}

export function slashItems(ctx: SlashContext, query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  const base = baseItems(ctx);
  // Linked things only show once you start typing, so the first menu stays short.
  const all = q ? [...base, ...linkedItems(ctx).filter((l) => !base.some((b) => b.label === l.label))] : base;
  // Every word must appear in the name or keywords, so "2 col" and "math block" both find their block.
  const words = q.split(/\s+/).filter(Boolean);
  return all.filter((i) => words.every((w) => `${i.label} ${i.keywords ?? ''}`.toLowerCase().includes(w))).slice(0, 30);
}

/** `/` opens the block menu: every kind of block a page can hold. */
export const PageSlash = Extension.create<{ context: () => SlashContext }>({
  name: 'pageSlash',
  addOptions() {
    return { context: () => ({ newDatabase: async () => null, newSubPage: async () => null, openSubPage: () => {}, databases: () => [], boards: () => [], notes: () => [], pickImage: () => {}, openCamera: () => {} }) };
  },
  addProseMirrorPlugins() {
    const { context } = this.options;
    return [
      Suggestion<SuggestionItem, SuggestionItem>({
        editor: this.editor,
        pluginKey: new PluginKey('pageSlash'),
        char: '/',
        startOfLine: false,
        // Names have spaces ("2 columns"), but once a query with a space matches nothing the menu
        // closes, so a slash in a sentence doesn't keep it open.
        allowSpaces: true,
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.spec.code) return false;
          const query = state.doc.textBetween(range.from, range.to).slice(1);
          return !/\s/.test(query) || (!/\s\s/.test(query) && slashItems(context(), query).length > 0);
        },
        items: ({ query }) => slashItems(context(), query),
        command: ({ editor, range, props }) => void (props as SlashItem).run(editor, range),
        render: renderSuggestion('No block with that name'),
      }),
    ];
  },
});
