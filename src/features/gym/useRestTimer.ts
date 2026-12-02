import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnnounce } from '../../app/feedback/Announcer';
import { adjustRest, loadRest, restExpired, saveRest, startRest, type Rest } from './rest';
import { playRestAlert, primeRestAlert } from './restAlert';

const TICK_MS = 250;

/**
 * Rest countdown for one workout. Kept in localStorage, so it survives
 * switching exercises, reloads and the app going to the background. Alerts
 * once when it reaches zero (or on return, if it ended while away).
 */
export function useRestTimer(sessionId: string) {
  const announce = useAnnounce();
  const [rest, setRestState] = useState<Rest | null>(() => loadRest(sessionId, Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const alerted = useRef<number | null>(null);

  const setRest = useCallback((next: Rest | null) => {
    saveRest(next);
    setRestState(next);
    setNow(Date.now());
  }, []);

  // Each tick moves the clock, alerts once at zero and clears the bar once "Rest over" has shown.
  useEffect(() => {
    if (!rest) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= rest.endsAt && alerted.current !== rest.endsAt) {
        alerted.current = rest.endsAt;
        // An old rest restored after a reload has already ended: no beep for it.
        if (t - rest.endsAt < 5_000) playRestAlert();
        announce('Rest over. Time for the next set.');
      }
      if (restExpired(rest, t)) setRest(null);
    };
    const id = setInterval(tick, TICK_MS);
    return () => clearInterval(id);
  }, [rest, announce, setRest]);

  const start = useCallback(
    (exerciseName: string, seconds: number) => {
      primeRestAlert();
      const next = startRest(sessionId, exerciseName, seconds, Date.now());
      setRest(next);
      if (next) announce(`Rest started: ${seconds} seconds.`);
    },
    [sessionId, setRest, announce],
  );

  const adjust = useCallback(
    (seconds: number) => {
      if (rest) setRest(adjustRest(rest, seconds, Date.now()));
    },
    [rest, setRest],
  );

  const stop = useCallback(() => setRest(null), [setRest]);

  return { rest, now, start, adjust, stop };
}
