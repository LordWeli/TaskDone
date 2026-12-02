import { useEffect, useRef } from 'react';
import { hrefFor, type GymScreen, type Route } from '../../app/router';
import { EvolutionDetailScreen } from './screens/EvolutionDetailScreen';
import { EvolutionScreen } from './screens/EvolutionScreen';
import { ExerciseScreen } from './screens/ExerciseScreen';
import { ExercisesScreen } from './screens/ExercisesScreen';
import { FocusScreen } from './screens/FocusScreen';
import { HubScreen } from './screens/HubScreen';
import { WorkoutsScreen } from './screens/WorkoutsScreen';
import './gym.css';

function Screen({ route }: { route: GymScreen }) {
  switch (route.screen) {
    case 'hub':
      return <HubScreen />;
    case 'evolution':
      return <EvolutionScreen />;
    case 'evolutionDetail':
      return <EvolutionDetailScreen exerciseId={route.exerciseId} />;
    case 'workouts':
      return <WorkoutsScreen workoutId={route.workoutId} />;
    case 'exercises':
      return <ExercisesScreen />;
    case 'exercise':
      return <ExerciseScreen exerciseId={route.exerciseId} addTo={route.addTo} />;
    case 'session':
      return <FocusScreen sessionId={route.sessionId} exerciseId={route.exerciseId} />;
  }
}

/** Screen key: query-only changes (picked exercise, selected split) keep the same screen. */
function screenKey(route: GymScreen): string {
  const href = hrefFor({ module: 'gym', ...route } as Route);
  return href.split('?')[0] ?? href;
}

/** GymWork: picks the screen for the route; on navigation, scrolls up and moves focus to the title. */
export function GymModule({ route }: { route: GymScreen }) {
  const key = screenKey(route);
  const root = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    const heading = root.current?.querySelector<HTMLElement>('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [key]);

  return (
    <div ref={root} className="gym" data-screen={route.screen}>
      <div key={key} className="gym__screen">
        <Screen route={route} />
      </div>
    </div>
  );
}
