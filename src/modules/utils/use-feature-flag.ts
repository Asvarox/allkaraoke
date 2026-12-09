import { useFeatureFlagEnabled } from 'posthog-js/react';
import { ValuesType } from 'utility-types';

import { FeatureFlags } from '~/modules/utils/feature-flags';
import isDev from '~/modules/utils/is-dev';
import isE2E from '~/modules/utils/is-e2-e';

/** `defaultValue` is returned until flags load, so a flag defaulting to on doesn't flicker in */
export default function useFeatureFlag(flag: ValuesType<typeof FeatureFlags>, defaultValue = false) {
  const flags = useFeatureFlagEnabled(flag, defaultValue);

  return isDev() || isE2E() ? true : flags;
}
