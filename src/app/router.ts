import { useSyncExternalStore } from 'react';

/**
 * Hash routing without a library. The route is the state, so the phone and
 * browser back buttons work. In-app pushes carry `{ inApp: true }` in
 * history state, which lets a screen's Back button pop instead of pushing.
 */

export type GymScreen =
  | { screen: 'hub' }
  | { screen: 'evolution' }
  | { screen: 'evolutionDetail'; exerciseId: string }
  | { screen: 'workouts'; workoutId?: string }
  | { screen: 'exercises' }
  | { screen: 'exercise'; exerciseId: string; addTo?: string }
  | { screen: 'session'; sessionId: string; exerciseId?: string };

export type Route = { module: 'tasks' } | ({ module: 'gym' } & GymScreen);

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const [path = '', query = ''] = raw.split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean).map(decode);
  if (parts[0] !== 'gym') return { module: 'tasks' };

  const [, section, id] = parts;
  switch (section) {
    case undefined:
      return { module: 'gym', screen: 'hub' };
    case 'evolution':
      return id
        ? { module: 'gym', screen: 'evolutionDetail', exerciseId: id }
        : { module: 'gym', screen: 'evolution' };
    case 'workouts': {
      const workoutId = params.get('w');
      return workoutId
        ? { module: 'gym', screen: 'workouts', workoutId }
        : { module: 'gym', screen: 'workouts' };
    }
    case 'exercises': {
      if (!id) return { module: 'gym', screen: 'exercises' };
      const addTo = params.get('addTo');
      return addTo
        ? { module: 'gym', screen: 'exercise', exerciseId: id, addTo }
        : { module: 'gym', screen: 'exercise', exerciseId: id };
    }
    case 'session': {
      if (!id) return { module: 'gym', screen: 'hub' };
      const exerciseId = params.get('ex');
      return exerciseId
        ? { module: 'gym', screen: 'session', sessionId: id, exerciseId }
        : { module: 'gym', screen: 'session', sessionId: id };
    }
    default:
      return { module: 'gym', screen: 'hub' };
  }
}

const enc = encodeURIComponent;

export function hrefFor(route: Route): string {
  if (route.module === 'tasks') return '#/';
  switch (route.screen) {
    case 'hub':
      return '#/gym';
    case 'evolution':
      return '#/gym/evolution';
    case 'evolutionDetail':
      return `#/gym/evolution/${enc(route.exerciseId)}`;
    case 'workouts':
      return route.workoutId ? `#/gym/workouts?w=${enc(route.workoutId)}` : '#/gym/workouts';
    case 'exercises':
      return '#/gym/exercises';
    case 'exercise':
      return `#/gym/exercises/${enc(route.exerciseId)}${route.addTo ? `?addTo=${enc(route.addTo)}` : ''}`;
    case 'session':
      return `#/gym/session/${enc(route.sessionId)}${route.exerciseId ? `?ex=${enc(route.exerciseId)}` : ''}`;
  }
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener('hashchange', notify);
    window.addEventListener('popstate', notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('hashchange', notify);
      window.removeEventListener('popstate', notify);
    }
  };
}

let cachedHash: string | null = null;
let cachedRoute: Route = { module: 'tasks' };
function getRoute(): Route {
  const hash = window.location.hash;
  if (hash !== cachedHash) {
    cachedHash = hash;
    cachedRoute = parseHash(hash);
  }
  return cachedRoute;
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRoute, () => cachedRoute);
}

export function navigate(to: Route | string, options: { replace?: boolean } = {}) {
  const href = typeof to === 'string' ? to : hrefFor(to);
  if (href === window.location.hash || (href === '#/' && window.location.hash === '')) return;
  if (options.replace) {
    window.history.replaceState(window.history.state, '', href);
  } else {
    window.history.pushState({ inApp: true }, '', href);
  }
  notify();
}

/** Back to the previous in-app screen, or replace with `parent` when the app was opened here. */
export function goBack(parent: Route) {
  const state = window.history.state as { inApp?: boolean } | null;
  if (state?.inApp) window.history.back();
  else navigate(parent, { replace: true });
}
