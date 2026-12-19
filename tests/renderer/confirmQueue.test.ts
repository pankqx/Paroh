import { describe, expect, it } from 'vitest';
import { ConfirmQueue } from '../../src/renderer/app/confirmQueue';

describe('ConfirmQueue (in-app questions in place of window.confirm)', () => {
  it('answers no at once when nothing draws the questions, so a delete never goes ahead unseen', async () => {
    const q = new ConfirmQueue();
    expect(await q.ask({ title: 'Delete?' })).toBe(false);
  });

  it('resolves with the answer given and moves on to the next question', async () => {
    const q = new ConfirmQueue();
    const shown: (string | null)[] = [];
    q.subscribe((p) => shown.push(p?.title ?? null));
    const first = q.ask({ title: 'One' });
    const second = q.ask({ title: 'Two' });
    q.answer(q.current()!.id, true);
    expect(await first).toBe(true);
    q.answer(q.current()!.id, false);
    expect(await second).toBe(false);
    expect(shown).toEqual([null, 'One', 'Two', null]);
  });

  it('ignores an answer for a question that is no longer on screen', async () => {
    const q = new ConfirmQueue();
    q.subscribe(() => undefined);
    const p = q.ask({ title: 'One' });
    const id = q.current()!.id;
    q.answer(id + 99, true);
    expect(q.current()?.title).toBe('One');
    q.answer(id, false);
    expect(await p).toBe(false);
  });

  it('answers waiting questions no when the last window unmounts', async () => {
    const q = new ConfirmQueue();
    const stop = q.subscribe(() => undefined);
    const p = q.ask({ title: 'Delete?' });
    stop();
    expect(await p).toBe(false);
  });
});
