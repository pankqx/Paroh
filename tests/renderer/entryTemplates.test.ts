import { describe, expect, it } from 'vitest';
import { canOfferTemplates, ENTRY_TEMPLATES, entryTemplate } from '../../src/renderer/features/editor/entryTemplates';

describe('entry templates', () => {
  it('has unique ids, a title and a body for each', () => {
    expect(new Set(ENTRY_TEMPLATES.map((t) => t.id)).size).toBe(ENTRY_TEMPLATES.length);
    for (const t of ENTRY_TEMPLATES) {
      expect(t.title.trim()).not.toBe('');
      expect(t.body).toMatch(/^## /);
    }
  });

  it('finds a template by id and none for an unknown one', () => {
    expect(entryTemplate('gratitude')?.label).toBe('Gratitude');
    expect(entryTemplate('nope')).toBeUndefined();
  });

  it('offers templates only on a blank page', () => {
    expect(canOfferTemplates('')).toBe(true);
    expect(canOfferTemplates('  \n')).toBe(true);
    expect(canOfferTemplates('Hello')).toBe(false);
  });
});
