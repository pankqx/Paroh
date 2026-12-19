import Highlight from '@tiptap/extension-highlight';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';
import type { AnyExtension } from '@tiptap/core';
import { Markdown } from 'tiptap-markdown';
import { MediaBlock } from '../../editor/tiptap-extensions/mediaBlock';
import { WikilinkText } from '../../editor/tiptap-extensions/wikilinkText';
import { DatabaseBlock, Embed, PageLink } from './blocks';
import { Callout } from './callout';
import { Column, Columns } from './columns';
import { MathBlock, MathInline } from './math';
import { Toggle } from './toggle';
import { FlowPreview } from './flowPreview';

/**
 * What a page can hold. Everything is plain Markdown in the file; the few blocks Markdown has no word
 * for (toggles, columns, databases, cards) are small HTML elements other apps still show sensibly, and
 * callouts and maths use the Obsidian/GitHub syntax.
 */
export function pageContentExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({ heading: { levels: [1, 2, 3] }, text: false, link: false }),
    WikilinkText,
    Highlight.configure({ multicolor: true }),
    TextStyle,
    Color,
    TaskList,
    TaskItem.configure({ nested: true }),
    MediaBlock,
    Callout,
    Toggle,
    Columns,
    Column,
    MathInline,
    MathBlock,
    Table.configure({ resizable: false, HTMLAttributes: { class: 'pg-table' } }),
    TableRow,
    TableHeader,
    TableCell,
    DatabaseBlock,
    PageLink,
    Embed,
    FlowPreview,
    // As in entries, `html: true` only lets these blocks' own tags through; anything else in a file
    // still has to fit the editor's schema, so scripts and unknown tags are dropped (security.md).
    Markdown.configure({ html: true, transformPastedText: true, transformCopiedText: true }),
  ];
}
