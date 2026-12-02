import { Link } from './Link';
import { MODULES } from './modules';
import type { Route } from './router';
import './ModuleNav.css';

/** Bottom tab bar, one tab per registered module. */
export function ModuleNav({ active }: { active: Route['module'] }) {
  return (
    <nav className="module-nav" aria-label="Modules">
      <ul className="module-nav__list">
        {MODULES.map(({ id, label, icon: Icon, route }) => (
          <li key={id} className="module-nav__item">
            <Link
              to={route}
              replace
              className="module-nav__tab"
              aria-current={id === active ? 'page' : undefined}
            >
              <Icon size={24} />
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="module-nav__version">v{__APP_VERSION__}</p>
    </nav>
  );
}
