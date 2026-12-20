import posthog from 'posthog-js';
import { TransitionFunction, addTransitionType, startTransition } from 'react';

import afterNextPaint from '~/modules/utils/after-next-paint';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import isDev from '~/modules/utils/is-dev';
import isE2E from '~/modules/utils/is-e2-e';

/** Transition type the page-level `<ViewTransition>` (around the routes) animates on */
export const PAGE_TRANSITION = 'page';

const paintsFirst = () =>
  isDev() || isE2E() || posthog.getFeatureFlag(FeatureFlags.PaintBeforeViewTransition) === 'test';

/**
 * Runs `update` in a React transition tagged with view-transition types. React renders the new screen without blocking
 * input, then commits it inside `document.startViewTransition`, animating the `<ViewTransition>` boundaries that
 * listen for one of the types (and every element with a CSS `view-transition-name`).
 * In the experiment's `test` variant the transition starts once the current frame is painted: the browser paints nothing
 * from the old screen's snapshot until the new one is captured, so starting it from an input handler would hold the
 * input's paint (and INP) that long. Reading the flag here is what enrols the player, at their first screen change.
 * An async `update` is a React action: transitions started until it settles join it, types included. Wrap state
 * updates made after an `await` in `startTransition`.
 */
export default function startViewTransition(update: TransitionFunction, types: string[] = [PAGE_TRANSITION]) {
  const start = () =>
    startTransition(() => {
      types.forEach(addTransitionType);
      return update();
    });

  if (paintsFirst()) void afterNextPaint().then(start);
  else start();
}

let running = 0;
const waiting: Array<() => void> = [];

/** `onUpdate`/`onEnter`/`onExit` handler for `<ViewTransition>`: marks a transition as running until it finishes */
export const trackViewTransition = () => {
  running++;
  return () => {
    running--;
    if (running === 0) waiting.splice(0).forEach((resolve) => resolve());
  };
};

export const isViewTransitionRunning = () => running > 0;

/**
 * Resolves once no view transition is running. The page is frozen and ignores input during one,
 * so heavy rendering and fullscreen requests wait for it.
 */
export const whenViewTransitionFinished = () =>
  running === 0 ? Promise.resolve() : new Promise<void>((resolve) => waiting.push(resolve));
