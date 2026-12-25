import posthog from 'posthog-js';
import { useEffect, useState } from 'react';

import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';

/** How long a direct visit waits for PostHog, which might be blocked */
const EVALUATION_TIMEOUT_MS = 3_000;

/** Whether Wrapped is there at all. `undefined` until the flags load, for the page not to turn people away too soon */
export default function useWrappedEnabled() {
  const isEnabled = useFeatureFlag(FeatureFlags.Wrapped);
  const [isEvaluated, setIsEvaluated] = useState(false);

  useEffect(() => {
    const settle = () => setIsEvaluated(true);
    const timeout = setTimeout(settle, EVALUATION_TIMEOUT_MS);
    const unsubscribe = posthog.onFeatureFlags(settle);

    return () => {
      clearTimeout(timeout);
      unsubscribe();
    };
  }, []);

  if (isEnabled) return true;
  return isEvaluated ? false : undefined;
}
