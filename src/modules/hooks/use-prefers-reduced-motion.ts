import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

const subscribe = (onChange: () => void) => {
  const mediaQuery = global.matchMedia?.(QUERY);
  mediaQuery?.addEventListener('change', onChange);
  return () => mediaQuery?.removeEventListener('change', onChange);
};

const getSnapshot = () => global.matchMedia?.(QUERY).matches ?? false;

/** Tracks the OS "reduce motion" preference, updating when the user toggles it */
export default function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
