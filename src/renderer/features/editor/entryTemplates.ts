/**
 * Ready-made starts for an empty entry, after StoryPad's templates. Each body is plain Markdown,
 * so the entry stays an ordinary file; the headings are only there to get the words going.
 */
export interface EntryTemplate {
  id: string;
  label: string;
  /** Used only when the entry has no title yet. */
  title: string;
  body: string;
}

export const ENTRY_TEMPLATES: readonly EntryTemplate[] = [
  {
    id: 'gratitude',
    label: 'Gratitude',
    title: 'Three good things',
    body: '## Three things I am grateful for\n\n1. \n2. \n3. \n\n## Why they mattered\n\n',
  },
  {
    id: 'morning',
    label: 'Morning pages',
    title: 'Morning pages',
    body: '## On my mind this morning\n\n\n\n## Today I want to\n\n- [ ] \n- [ ] \n\n## One kind thing I will do\n\n',
  },
  {
    id: 'evening',
    label: 'Evening review',
    title: 'Evening review',
    body: '## What happened today\n\n\n\n## What went well\n\n\n\n## What I would do differently\n\n\n\n## Tomorrow\n\n- [ ] \n',
  },
  {
    id: 'day-out',
    label: 'A day out',
    title: 'A day out',
    body: '## Where I went\n\n\n\n## Who I was with\n\n\n\n## The moment I want to remember\n\n\n\n## Photos\n\nDrop photos here.\n',
  },
  {
    id: 'feelings',
    label: 'How I feel',
    title: 'How I feel',
    body: '## Right now I feel\n\n\n\n## Because\n\n\n\n## What would help\n\n',
  },
];

export function entryTemplate(id: string): EntryTemplate | undefined {
  return ENTRY_TEMPLATES.find((t) => t.id === id);
}

/** Templates are offered only while the page is still blank. */
export const canOfferTemplates = (body: string): boolean => body.trim() === '';
