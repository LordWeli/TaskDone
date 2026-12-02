import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../../../app/feedback/Announcer';
import { useSuggesterLoader } from './SuggesterProvider';
import type { Alternative, AlternativesInput } from './types';

export type AlternativesState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; items: Alternative[] }
  | { status: 'failed'; message: string };

/**
 * Asks the AI for exercises that can replace the current one. There is no
 * rule-based fallback: without the AI it says why. Nothing is sent until
 * `request` is called. Resets when `key` changes.
 */
export function useAlternatives(key: string) {
  const loader = useSuggesterLoader();
  const announce = useAnnounce();
  const [state, setState] = useState<AlternativesState>({ status: 'idle' });
  const [prevKey, setPrevKey] = useState(key);
  const run = useRef(0);

  if (key !== prevKey) {
    setPrevKey(key);
    setState({ status: 'idle' });
  }
  useEffect(() => {
    run.current++;
  }, [key]);

  const request = useCallback(
    async (input: AlternativesInput) => {
      const id = ++run.current;
      const fail = (message: string) => {
        setState({ status: 'failed', message });
        announce(message);
      };
      if (!loader) return fail('Alternatives need the AI, which is not set up here.');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return fail('You are offline. Alternatives need the AI.');
      }
      setState({ status: 'loading' });
      try {
        const suggester = await loader();
        const items = await suggester.alternatives(input);
        if (run.current !== id) return;
        setState({ status: 'ready', items });
        announce(`Alternatives: ${items.map((x) => x.name).join(', ')}.`);
      } catch (error) {
        console.warn('AI alternatives failed', error);
        if (run.current === id) fail('AI is unavailable right now. Try again in a moment.');
      }
    },
    [loader, announce],
  );

  const dismiss = useCallback(() => {
    run.current++;
    setState({ status: 'idle' });
  }, []);

  return { state, request, dismiss };
}
