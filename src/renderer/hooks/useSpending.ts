import { useCallback, useEffect, useState } from 'react';
import type { Result } from '../../shared/types/Result';
import type { SpendInput, SpendingData } from '../../shared/types/Spending';
import { settle } from './settle';

/** What you spent and the monthly budget, read from Spending.md and kept fresh after each change. */
export function useSpending() {
  const [data, setData] = useState<SpendingData>({ entries: [] });
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: Result<SpendingData>) => (r.ok ? setData(r.value) : setError(r.error)), []);
  const load = useCallback(() => window.paroh.spending.list().then(apply), [apply]);

  useEffect(() => {
    void window.paroh.spending.list().then(apply);
    return window.paroh.vault.onChanged((c) => c.reset && void load());
  }, [apply, load]);

  const run = useCallback(
    async (action: () => Promise<Result<unknown>>) => {
      const result = await settle(action);
      setError(result.ok ? null : result.error);
      await load().catch(() => undefined);
      return result.ok;
    },
    [load],
  );

  return {
    entries: data.entries,
    budget: data.budget,
    error,
    dismissError: () => setError(null),
    create: (input: SpendInput) => run(() => window.paroh.spending.create(input)),
    update: (id: string, input: SpendInput) => run(() => window.paroh.spending.update(id, input)),
    remove: (id: string) => run(() => window.paroh.spending.remove(id)),
    setBudget: (amount: number | null) => run(() => window.paroh.spending.setBudget(amount)),
  };
}
