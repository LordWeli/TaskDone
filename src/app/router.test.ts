import { hrefFor, parseHash, type Route } from './router';

describe('hash router', () => {
  const cases: [string, Route][] = [
    ['', { module: 'tasks' }],
    ['#/', { module: 'tasks' }],
    ['#/gym', { module: 'gym', screen: 'hub' }],
    ['#/gym/evolution', { module: 'gym', screen: 'evolution' }],
    ['#/gym/evolution/abc', { module: 'gym', screen: 'evolutionDetail', exerciseId: 'abc' }],
    ['#/gym/workouts', { module: 'gym', screen: 'workouts' }],
    ['#/gym/workouts?w=w1', { module: 'gym', screen: 'workouts', workoutId: 'w1' }],
    ['#/gym/exercises', { module: 'gym', screen: 'exercises' }],
    [
      '#/gym/exercises/new?addTo=w1',
      { module: 'gym', screen: 'exercise', exerciseId: 'new', addTo: 'w1' },
    ],
    [
      '#/gym/session/s1?ex=e1',
      { module: 'gym', screen: 'session', sessionId: 's1', exerciseId: 'e1' },
    ],
  ];

  it.each(cases)('parses %s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
  });

  it.each(cases.slice(1))('round-trips %s', (_, route) => {
    expect(parseHash(hrefFor(route))).toEqual(route);
  });

  it('falls back to the hub for unknown gym paths', () => {
    expect(parseHash('#/gym/nowhere')).toEqual({ module: 'gym', screen: 'hub' });
    expect(parseHash('#/gym/session')).toEqual({ module: 'gym', screen: 'hub' });
  });
});
