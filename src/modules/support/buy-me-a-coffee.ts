import posthog from 'posthog-js';

import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';

export const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/allkaraoke.party';

/** Every coffee link and prompt in the app shows only while this flag is on */
export const useCoffeeLinksEnabled = () => !!useFeatureFlag(FeatureFlags.BuyMeACoffee);

export type CoffeeLinkPlacement = `results-${'qr' | 'link'}` | 'menu-footer' | 'remote-mic';

/** One event for every coffee link, so placements can be compared side by side. */
export const trackCoffeeLinkClick = (placement: CoffeeLinkPlacement) =>
  posthog.capture('coffeeLinkClicked', { placement });
