import { createContext, useContext, type ReactNode } from 'react';
import type { Suggester } from './types';

/** Loads the AI suggester on demand (its SDK is a separate chunk). Null: rule-based only. */
export type SuggesterLoader = (() => Promise<Suggester>) | null;

const SuggesterContext = createContext<SuggesterLoader>(null);

export function SuggesterProvider({
  loader,
  children,
}: {
  loader: SuggesterLoader;
  children: ReactNode;
}) {
  return <SuggesterContext.Provider value={loader}>{children}</SuggesterContext.Provider>;
}

export function useSuggesterLoader(): SuggesterLoader {
  return useContext(SuggesterContext);
}
