import { useCallback, useEffect, useState } from 'react';
import type { MoneyInput } from '../../shared/ipc-contract';
import type { MoneyEntry } from '../../shared/types/Money';
import type { Result } from '../../shared/types/Result';
import { settle } from './settle';

export function useMoney() {
  const [entries, setEntries] = useState<MoneyEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: Result<MoneyEntry[]>) => (r.ok ? setEntries(r.value) : setError(r.error)), []);
  const load = useCallback(() => window.paroh.money.list().then(apply), [apply]);

  useEffect(() => {
    void window.paroh.money.list().then(apply);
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
    entries,
    error,
    dismissError: () => setError(null),
    create: (input: MoneyInput) => run(() => window.paroh.money.create(input)),
    update: (id: string, input: MoneyInput) => run(() => window.paroh.money.update(id, input)),
    toggle: (id: string) => run(() => window.paroh.money.toggle(id)),
    remove: (id: string) => run(() => window.paroh.money.remove(id)),
  };
}
