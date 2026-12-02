import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { hrefFor, navigate, type Route } from './router';

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: Route;
  replace?: boolean;
};

/** In-app link: a real anchor (middle-click, long-press work) that pushes through the router. */
export function Link({ to, replace, onClick, ...rest }: LinkProps) {
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to, replace ? { replace } : {});
  };
  return <a href={hrefFor(to)} onClick={handle} {...rest} />;
}
