import { useFeatureFlagVariantKey } from 'posthog-js/react';

import { FeatureFlags } from '~/modules/utils/feature-flags';
import isDev from '~/modules/utils/is-dev';
import isE2E from '~/modules/utils/is-e2-e';

/** Groups an artist's songs into a section in the song list, in the `artist_sections` experiment's `test` variant */
export default function useArtistSectionsEnabled() {
  const variant = useFeatureFlagVariantKey(FeatureFlags.ArtistSections);

  return isDev() || isE2E() || variant === 'test';
}
