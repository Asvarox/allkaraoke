import posthog from 'posthog-js';

export const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/allkaraoke.party';

export type CoffeeLinkPlacement = `results-${'qr' | 'link'}` | 'menu-footer' | 'remote-mic';

/** One event for every coffee link, so placements can be compared side by side. */
export const trackCoffeeLinkClick = (placement: CoffeeLinkPlacement) =>
  posthog.capture('coffeeLinkClicked', { placement });
