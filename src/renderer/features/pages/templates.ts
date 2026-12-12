import type { PageProperty, PageTint } from '../../../shared/types/Page';

/**
 * Starting points for a new page. `{{database}}` is replaced by a fresh database when the page is
 * made, and `{{today}}` by today's date. Pages saved as templates sit next to these in the menu.
 */
export interface BuiltInTemplate {
  id: string;
  name: string;
  hint: string;
  title: string;
  tint: PageTint;
  coverLabel?: string;
  properties: PageProperty[];
  body: string;
  /** The name of the database `{{database}}` creates. */
  database?: string;
}

const status = (value = 'Not started'): PageProperty => ({ name: 'Status', type: 'select', value, options: ['Not started', 'In progress', 'Done'] });

export const BUILT_IN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'project',
    name: 'Project',
    hint: 'Goal, plan and a task board',
    title: 'New project',
    tint: 'pages',
    properties: [status('In progress'), { name: 'Due', type: 'date', value: '' }, { name: 'Tags', type: 'tags', value: [] }],
    body: '> [!tip]\n> What does done look like? Write it in one line.\n\n## Plan\n\n- [ ] First step\n\n- [ ] Second step\n\n{{database}}\n\n<details>\n<summary>Notes and research</summary>\n\nLinks, ideas and anything you find along the way. Type [[ to link another page.\n\n</details>',
    database: 'Tasks',
  },
  {
    id: 'meeting',
    name: 'Meeting notes',
    hint: 'Agenda, notes and action items',
    title: 'Meeting',
    tint: 'library',
    properties: [
      { name: 'Date', type: 'date', value: '{{today}}' },
      { name: 'People', type: 'text', value: '' },
    ],
    body: '## Agenda\n\n1. \n\n## Notes\n\n\n\n## Action items\n\n- [ ] ',
  },
  {
    id: 'class',
    name: 'Class notes',
    hint: 'Key ideas, formulas and questions',
    title: 'Class notes',
    tint: 'lookback',
    properties: [
      { name: 'Subject', type: 'text', value: '' },
      { name: 'Date', type: 'date', value: '{{today}}' },
    ],
    body: '## Key ideas\n\n- \n\n## Formulas\n\n$$\na^2 + b^2 = c^2\n$$\n\n<details>\n<summary>Questions to ask</summary>\n\n- \n\n</details>',
  },
  {
    id: 'reading',
    name: 'Reading list',
    hint: 'Books and articles on a board',
    title: 'Reading list',
    tint: 'boards',
    properties: [],
    body: 'Everything worth reading, in one place. Move a card when you start or finish it.\n\n{{database}}',
    database: 'Reading list',
  },
  {
    id: 'weekly',
    name: 'Weekly review',
    hint: 'Wins, lessons and next week',
    title: 'Weekly review',
    tint: 'habits',
    properties: [{ name: 'Week of', type: 'date', value: '{{today}}' }],
    body: '<div data-columns>\n<div data-column>\n\n### Wins\n\n- \n\n</div>\n<div data-column>\n\n### Lessons\n\n- \n\n</div>\n</div>\n\n## Next week\n\n- [ ] ',
  },
];

const pad = (n: number) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Fills `{{today}}` in a template's properties. */
export function fillProperties(props: PageProperty[], today = todayIso()): PageProperty[] {
  return props.map((p) => (typeof p.value === 'string' ? { ...p, value: p.value.replace('{{today}}', today) } : { ...p }));
}
