import { startTransition, useEffect, useState } from 'react';
import { navigate } from 'wouter/use-browser-location';

// wouter patches pushState/replaceState to dispatch these too
const LOCATION_EVENTS = ['popstate', 'pushState', 'replaceState', 'hashchange'];

/**
 * Reads a URL-derived value, updating it in a React transition. wouter's own hooks use `useSyncExternalStore`, whose
 * updates always render synchronously, so `<ViewTransition>` couldn't animate navigation. `read` must be stable.
 */
export function useTransitionLocationProperty<T>(read: () => T): T {
  const [value, setValue] = useState(read);

  useEffect(() => {
    // Inside an outer `startTransition` (e.g. a pushState from `startViewTransition`) this joins it, keeping its types
    const update = () => startTransition(() => setValue(read()));
    update();
    LOCATION_EVENTS.forEach((event) => addEventListener(event, update));
    return () => LOCATION_EVENTS.forEach((event) => removeEventListener(event, update));
  }, [read]);

  return value;
}

const currentPathname = () => global.location?.pathname ?? '/';
const currentSearch = () => global.location?.search ?? '';

/** wouter `hook` for `<Router>` */
export const useTransitionLocation = (): [string, typeof navigate] => [
  useTransitionLocationProperty(currentPathname),
  navigate,
];

/** wouter `searchHook` for `<Router>` */
export const useTransitionSearch = () => useTransitionLocationProperty(currentSearch);
