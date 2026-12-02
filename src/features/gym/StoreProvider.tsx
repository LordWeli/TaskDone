import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { GymSnapshot, GymStore } from './store';

const GymStoreContext = createContext<GymStore | null>(null);

export function GymStoreProvider({ store, children }: { store: GymStore; children: ReactNode }) {
  return <GymStoreContext.Provider value={store}>{children}</GymStoreContext.Provider>;
}

export function useGymStore(): GymStore {
  const store = useContext(GymStoreContext);
  if (!store) throw new Error('useGymStore must be used inside <GymStoreProvider>');
  return store;
}

export function useGymSnapshot(): GymSnapshot {
  const store = useGymStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
