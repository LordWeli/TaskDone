import { useMemo } from 'react';
import { createFirestoreGymStore } from '../features/gym/firestoreStore';
import type { SuggesterLoader } from '../features/gym/suggestion/SuggesterProvider';
import { createFirestoreStore } from '../features/tasks/firestoreStore';
import { firestore } from '../lib/firestore';
import type { Account } from './Dashboard';
import { Shell } from './Shell';

// Firebase AI Logic (and App Check) load only when "Suggest" is first tapped, then stay.
let suggester: ReturnType<NonNullable<SuggesterLoader>> | null = null;
const loadSuggester: SuggesterLoader = () => {
  suggester ??= import('../features/gym/suggestion/gemini')
    .then((m) => m.createGeminiSuggester())
    .catch((error: unknown) => {
      suggester = null; // let the next tap retry, e.g. after going back online
      throw error;
    });
  return suggester;
};

/** Modules backed by Firestore for one user. Own chunk: the Firestore SDK is the heaviest part. */
export default function SyncedShell({ uid, account }: { uid: string; account: Account }) {
  const store = useMemo(() => createFirestoreStore(firestore(), uid), [uid]);
  const gymStore = useMemo(() => createFirestoreGymStore(firestore(), uid), [uid]);
  return <Shell store={store} gymStore={gymStore} suggester={loadSuggester} account={account} />;
}
