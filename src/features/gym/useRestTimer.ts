import { useCallback, useEffect, useState } from 'react';
import { loadRest, restExpired, saveRest, type Rest } from './rest';

const TICK_MS = 250;

/**
 * Rest stopwatch for one workout. Each logged set restarts it from zero. Kept
 * in localStorage, so it survives switching exercises and reloads.
 */
export function useRestTimer(sessionId: string) {
  const [rest, setRestState] = useState<Rest | null>(() => loadRest(sessionId, Date.now()));
  const [now, setNow] = useState(() => Date.now());

  const setRest = useCallback((next: Rest | null) => {
    saveRest(next);
    setRestState(next);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (restExpired(rest, t)) setRest(null);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [rest, setRest]);

  const start = useCallback(
    (exerciseName: string) => setRest({ sessionId, exerciseName, startedAt: Date.now() }),
    [sessionId, setRest],
  );
  const stop = useCallback(() => setRest(null), [setRest]);

  return { rest, now, start, stop };
}
