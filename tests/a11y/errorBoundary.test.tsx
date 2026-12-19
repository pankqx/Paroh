import axe from 'axe-core';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../src/renderer/components/ErrorBoundary';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Broken(): never {
  throw new Error('A hand-edited file did not parse');
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('ErrorBoundary (a screen that throws never blanks the window)', () => {
  it('shows a calm card with Try again and Reload in place of the broken screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = document.createElement('div');
    document.body.append(host);
    const leave = vi.fn();
    await act(async () => {
      createRoot(host).render(
        <main>
          <p>The menu still works</p>
          <ErrorBoundary onLeave={{ label: 'Go home', run: leave }}>
            <Broken />
          </ErrorBoundary>
        </main>,
      );
    });
    expect(host.textContent).toContain('The menu still works');
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Something went wrong on this screen');
    expect(host.textContent).toContain('A hand-edited file did not parse');
    const labels = [...host.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(['Go home', 'Try again', 'Reload']);
    const results = await axe.run(host);
    expect(results.violations).toEqual([]);
  });
});
