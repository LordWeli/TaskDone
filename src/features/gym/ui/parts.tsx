import type { ReactNode } from 'react';
import { Link } from '../../../app/Link';
import { CheckIcon, ChevronLeft, ChevronRight } from '../../../app/icons';
import { goBack, type Route } from '../../../app/router';
import type { ExerciseState } from '../planning';

/** Screen header: Back, title, optional trailing action. */
export function ScreenHeader({
  title,
  subtitle,
  parent,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  parent: Route;
  action?: ReactNode;
}) {
  return (
    <header className="screen-header">
      <button
        type="button"
        className="icon-button screen-header__back"
        aria-label="Back"
        onClick={() => goBack(parent)}
      >
        <ChevronLeft />
      </button>
      <div className="screen-header__titles">
        <h1 className="screen-header__title">{title}</h1>
        {subtitle && <p className="screen-header__subtitle">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export interface PillOption {
  id: string;
  label: string;
  /** Accessible name when the label alone is terse, e.g. "Workout A". */
  name?: string;
}

/** Toggle pills (letters, filters). One pressed at a time unless `multi`. */
export function Pills({
  label,
  options,
  selected,
  onToggle,
  tone = 'default',
  children,
}: {
  label: string;
  options: readonly PillOption[];
  selected: readonly string[];
  onToggle: (id: string) => void;
  tone?: 'default' | 'brand';
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={`pills pills--${tone}`}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className="pill"
          aria-pressed={selected.includes(o.id)}
          aria-label={o.name ? `${o.label}, ${o.name}` : undefined}
          onClick={() => onToggle(o.id)}
        >
          {o.label}
        </button>
      ))}
      {children}
    </div>
  );
}

/** Done = check, current = ring with dot, open = empty ring. Never color alone. */
export function StateMark({ state }: { state: ExerciseState }) {
  return (
    <span className={`state-mark state-mark--${state}`} aria-hidden="true">
      {state === 'done' && <CheckIcon size={16} />}
      {state === 'current' && <span className="state-mark__dot" />}
    </span>
  );
}

/** Large tappable card that navigates (hub entries, list rows). */
export function NavCard({
  to,
  icon,
  title,
  subtitle,
  trailing,
}: {
  to: Route;
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
}) {
  return (
    <Link to={to} className="nav-card">
      {icon && <span className="nav-card__icon">{icon}</span>}
      <span className="nav-card__text">
        <span className="nav-card__title">{title}</span>
        {subtitle && <span className="nav-card__subtitle">{subtitle}</span>}
      </span>
      {trailing}
      <ChevronRight size={20} className="nav-card__chevron" />
    </Link>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="gym-empty">
      <p className="gym-empty__title">{title}</p>
      <p className="gym-empty__body">{body}</p>
      {action}
    </div>
  );
}
