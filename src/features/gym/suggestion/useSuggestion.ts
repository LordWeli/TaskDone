import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../../../app/feedback/Announcer';
import { formatKg } from '../model';
import { localSuggestion } from './local';
import { useSuggesterLoader } from './SuggesterProvider';
import type { Suggestion, SuggestionInput } from './types';

export type SuggestionState =
  | { status: 'idle' }
  | { status: 'loading'; suggestion: Suggestion }
  | { status: 'ai'; suggestion: Suggestion }
  | { status: 'rule'; suggestion: Suggestion; note?: string };

/**
 * Shows the rule-based suggestion at once; the AI one replaces it when it
 * arrives. With no history, offline, without Firebase or on any AI error, the
 * rule-based one stays.
 * Nothing is sent until `request` is called. Resets when `key` changes.
 */
export function useSuggestion(key: string) {
  const loader = useSuggesterLoader();
  const announce = useAnnounce();
  const [state, setState] = useState<SuggestionState>({ status: 'idle' });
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
    async (input: SuggestionInput) => {
      const id = ++run.current;
      const local = localSuggestion(input);
      const say = (label: string, x: Suggestion) =>
        announce(
          `${label}: ${input.kind === 'time' ? `${x.reps} seconds` : x.weight === 0 ? `${x.reps} clean reps` : `${formatKg(x.weight)} kilograms for ${x.reps} reps`}. ${x.reason}`,
        );
      // Nothing logged yet, ever: the AI has nothing to go on, so the rule-based start is the answer.
      const nothingLogged = input.today.length === 0 && input.history.every((s) => s.length === 0);
      if (!loader || nothingLogged) {
        setState({ status: 'rule', suggestion: local });
        say('Rule-based suggestion', local);
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setState({ status: 'rule', suggestion: local, note: 'You are offline.' });
        say('Rule-based suggestion', local);
        return;
      }
      setState({ status: 'loading', suggestion: local });
      try {
        const suggester = await loader();
        const ai = await suggester.suggest(input);
        if (run.current === id) {
          setState({ status: 'ai', suggestion: ai });
          say('AI suggestion', ai);
        }
      } catch (error) {
        console.warn('AI suggestion failed; keeping the rule-based one', error);
        if (run.current === id) {
          setState({ status: 'rule', suggestion: local, note: 'AI is unavailable right now.' });
          say('Rule-based suggestion', local);
        }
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
