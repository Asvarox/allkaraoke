import { startTransition, useEffect, useState } from 'react';

import { isViewTransitionRunning, whenViewTransitionFinished } from '~/modules/utils/start-view-transition';

/**
 * False while the view transition that mounted the component runs, then true - set in a React
 * transition, so the heavy render it unlocks yields to input instead of freezing the page.
 */
export default function useAfterViewTransition() {
  const [ready, setReady] = useState(() => !isViewTransitionRunning());

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    whenViewTransitionFinished().then(() => {
      if (!cancelled) startTransition(() => setReady(true));
    });

    return () => {
      cancelled = true;
    };
  }, [ready]);

  return ready;
}
