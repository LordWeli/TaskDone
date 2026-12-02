import type { ComponentType } from 'react';
import { DumbbellIcon, TasksIcon } from './icons';
import type { Route } from './router';

/** Module registry: each entry becomes a tab in the bottom bar. New modules go here. */
export interface ModuleDef {
  id: Route['module'];
  label: string;
  icon: ComponentType<{ size?: number }>;
  route: Route;
}

export const MODULES: readonly ModuleDef[] = [
  { id: 'tasks', label: 'Tasks', icon: TasksIcon, route: { module: 'tasks' } },
  { id: 'gym', label: 'GymWork', icon: DumbbellIcon, route: { module: 'gym', screen: 'hub' } },
];
