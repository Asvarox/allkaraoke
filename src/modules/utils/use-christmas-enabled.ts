/**
 * Whether the Christmas season features are on. Always on for now so the landing page doesn't flash the
 * regular variant while PostHog flags load; switch to `FeatureFlags.Christmas` as the season closes.
 */
export default function useChristmasEnabled() {
  return true;
}
