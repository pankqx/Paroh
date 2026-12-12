import { createContext, useContext } from 'react';
import type { PageSummary } from '../../../shared/types/Page';

/** What blocks inside a page (links, embeds, databases) need from the Pages screen around them. */
export interface PagesEnv {
  pages: PageSummary[];
  boards: { id: string; title: string }[];
  notes: { id: string; title: string }[];
  openPage: (id: string, where?: 'here' | 'tab' | 'split') => void;
  openBoard: (id: string) => void;
  openNote: (id: string) => void;
  openEntry: (date: string) => void;
}

export const PagesContext = createContext<PagesEnv>({
  pages: [],
  boards: [],
  notes: [],
  openPage: () => {},
  openBoard: () => {},
  openNote: () => {},
  openEntry: () => {},
});

export const usePagesEnv = () => useContext(PagesContext);
