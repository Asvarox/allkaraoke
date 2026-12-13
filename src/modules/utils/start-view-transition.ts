// Resolves right after the browser paints the next frame, or at once in a hidden tab, which paints no frames
const afterNextPaint = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) return resolve();
    const done = () => {
      document.removeEventListener('visibilitychange', done);
      resolve();
    };
    document.addEventListener('visibilitychange', done);
    requestAnimationFrame(() => setTimeout(done, 0));
  });

let previousTransition: ViewTransition | null = null;
// Set from the call until the transition finishes, including the frame it waits for before starting
let activeTransition: Promise<void> | null = null;

/**
 * Starts a view transition once the current frame is painted. The page doesn't paint while a transition's update
 * renders, so starting it right in an input handler would hold the interaction's paint (and INP) until the new screen
 * is ready - instead the input gets its paint first and the transition follows a frame later.
 */
export default function startViewTransition(callback: (isTransitioning: boolean) => void | Promise<void>) {
  if (!document.startViewTransition) {
    callback(false);
    return;
  }

  const finished: Promise<void> = afterNextPaint().then(() => {
    try {
      // No-op if the previous transition already finished
      previousTransition?.skipTransition();
      const transition = document.startViewTransition(async () => {
        await callback(true);
      });
      // `ready` rejects with AbortError when a newer transition supersedes this one - expected, not an error
      transition.ready.catch(() => undefined);
      previousTransition = transition;

      return transition.finished.catch(() => undefined);
    } catch (e) {
      console.error(e);
    }
  });
  activeTransition = finished;
  finished.finally(() => {
    if (activeTransition === finished) activeTransition = null;
  });

  return { finished };
}

export const isViewTransitionRunning = () => activeTransition !== null;

/**
 * Resolves once no view transition is running. The page is frozen and ignores input during one,
 * so heavy rendering and fullscreen requests wait for it.
 */
export const whenViewTransitionFinished = async (): Promise<void> => {
  while (activeTransition) {
    await activeTransition;
  }
};
