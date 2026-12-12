let previousTransition: ViewTransition | null = null;
let activeTransition: ViewTransition | null = null;

export default function startViewTransition(callback: (isTransitioning: boolean) => void) {
  if (!document.startViewTransition) {
    callback(false);
  } else {
    try {
      // No-op if the previous transition already finished
      previousTransition?.skipTransition();
      const transition = document.startViewTransition(async () => {
        await callback(true);
      });
      // `ready` rejects with AbortError when a newer transition supersedes this one - expected, not an error
      transition.ready.catch(() => undefined);
      previousTransition = transition;
      activeTransition = transition;
      transition.finished
        .catch(() => undefined)
        .finally(() => {
          if (activeTransition === transition) activeTransition = null;
        });

      return transition;
    } catch (e) {
      console.error(e);
    }
  }
}

export const isViewTransitionRunning = () => activeTransition !== null;

/**
 * Resolves once no view transition is running. The page is frozen and ignores input during one,
 * so heavy rendering and fullscreen requests wait for it.
 */
export const whenViewTransitionFinished = async (): Promise<void> => {
  while (activeTransition) {
    await activeTransition.finished.catch(() => undefined);
  }
};
