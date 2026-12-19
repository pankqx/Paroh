import { useCallback, useEffect, useState } from 'react';
import type { Loan, LoanInput, LoanPaymentInput } from '../../shared/types/Loan';
import type { Result } from '../../shared/types/Result';
import { settle } from './settle';

/** Loans and their payments, read from Loans.md and kept fresh after each change. */
export function useLoans() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: Result<Loan[]>) => (r.ok ? setLoans(r.value) : setError(r.error)), []);
  const load = useCallback(() => window.paroh.loans.list().then(apply), [apply]);

  useEffect(() => {
    void window.paroh.loans.list().then(apply);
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
    loans,
    error,
    dismissError: () => setError(null),
    create: (input: LoanInput) => run(() => window.paroh.loans.create(input)),
    update: (id: string, input: LoanInput) => run(() => window.paroh.loans.update(id, input)),
    remove: (id: string) => run(() => window.paroh.loans.remove(id)),
    setClosed: (id: string, closed: boolean) => run(() => window.paroh.loans.setClosed(id, closed)),
    addPayment: (id: string, input: LoanPaymentInput) => run(() => window.paroh.loans.addPayment(id, input)),
    removePayment: (id: string, paymentId: string) => run(() => window.paroh.loans.removePayment(id, paymentId)),
  };
}
