/** The parts of prosemirror-markdown's serializer state the page blocks use. */
export interface MarkdownState {
  write(text?: string): void;
  text(text: string, escape?: boolean): void;
  ensureNewLine(): void;
  closeBlock(node: unknown): void;
  renderContent(node: unknown): void;
  wrapBlock(delim: string, firstDelim: string | null, node: unknown, f: () => void): void;
}

/** Minimal markdown-it surface for the maths rules. */
export interface MarkdownIt {
  inline: { ruler: { after(name: string, rule: string, fn: unknown): void } };
  block: { ruler: { before(name: string, rule: string, fn: unknown, options?: { alt: string[] }): void } };
  renderer: { rules: Record<string, (tokens: { content: string }[], idx: number) => string> };
}

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
