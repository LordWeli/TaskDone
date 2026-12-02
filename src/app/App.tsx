import { lazy, Suspense, useState } from 'react';
import { createLocalGymStore } from '../features/gym/localStore';
import type { GymStore } from '../features/gym/store';
import type { SuggesterLoader } from '../features/gym/suggestion/SuggesterProvider';
import { createLocalStore } from '../features/tasks/localStore';
import type { TaskStore } from '../features/tasks/store';
import { isFirebaseConfigured } from '../lib/firebaseConfig';
import { Shell } from './Shell';

const FirebaseApp = lazy(() => import('./FirebaseApp'));

interface AppProps {
  store?: TaskStore;
  gymStore?: GymStore;
  suggester?: SuggesterLoader;
}

/** Without Firebase config (or with injected stores, as in tests) the app runs on local storage. */
function LocalApp({ store, gymStore, suggester }: AppProps) {
  const [tasks] = useState(() => store ?? createLocalStore());
  const [gym] = useState(() => gymStore ?? createLocalGymStore());
  return <Shell store={tasks} gymStore={gym} suggester={suggester ?? null} />;
}

export function App(props: AppProps) {
  if (props.store || props.gymStore || !isFirebaseConfigured) return <LocalApp {...props} />;
  return (
    <Suspense fallback={<main className="app-loading" aria-busy="true" />}>
      <FirebaseApp />
    </Suspense>
  );
}
