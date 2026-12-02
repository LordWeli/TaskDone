import { GymModule } from '../features/gym/GymModule';
import { GymStoreProvider } from '../features/gym/StoreProvider';
import type { GymStore } from '../features/gym/store';
import {
  SuggesterProvider,
  type SuggesterLoader,
} from '../features/gym/suggestion/SuggesterProvider';
import { StoreProvider } from '../features/tasks/StoreProvider';
import type { TaskStore } from '../features/tasks/store';
import { Dashboard, type Account } from './Dashboard';
import { AnnouncerProvider } from './feedback/Announcer';
import { ToastProvider } from './feedback/Toaster';
import { ModuleNav } from './ModuleNav';
import { useRoute } from './router';

export interface ShellProps {
  store: TaskStore;
  gymStore: GymStore;
  suggester?: SuggesterLoader;
  account?: Account;
}

/** Providers around the modules, for any pair of stores. */
export function Shell({ store, gymStore, suggester = null, account }: ShellProps) {
  return (
    <StoreProvider store={store}>
      <GymStoreProvider store={gymStore}>
        <SuggesterProvider loader={suggester}>
          <AnnouncerProvider>
            <ToastProvider>
              <Modules account={account} />
            </ToastProvider>
          </AnnouncerProvider>
        </SuggesterProvider>
      </GymStoreProvider>
    </StoreProvider>
  );
}

function Modules({ account }: { account: Account | undefined }) {
  const route = useRoute();
  // Focus mode is a full-screen task: the tab bar steps aside.
  const showNav = !(route.module === 'gym' && route.screen === 'session');
  return (
    <>
      {route.module === 'tasks' ? (
        <Dashboard {...(account ? { account } : {})} />
      ) : (
        <GymModule route={route} />
      )}
      {showNav && <ModuleNav active={route.module} />}
    </>
  );
}
