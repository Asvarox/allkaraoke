import { startTransition, useEffect, useState } from 'react';

import { whenViewTransitionFinished } from '~/modules/utils/start-view-transition';

/**
 * False on the first render, then true once no view transition runs - set in a React transition, so the heavy render
 * it unlocks yields to input. React runs effects of a view-transition commit after its animation.
 */
export default function useAfterViewTransition() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    whenViewTransitionFinished().then(() => {
      if (!cancelled) startTransition(() => setReady(true));
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}
