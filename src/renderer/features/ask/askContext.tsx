import { createContext, useContext } from 'react';

/** How the Ask panel opens: empty, with a question asked straight away, or summing up the week. */
export type AskStart = { kind: 'ask'; question?: string } | { kind: 'week' };

export const AskContext = createContext<(start?: AskStart) => void>(() => {});

/** Opens Ask Paroh from anywhere: the dock, Ctrl K, the top bar or a screen. */
export function useOpenAsk(): (start?: AskStart) => void {
  return useContext(AskContext);
}
