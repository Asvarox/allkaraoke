import { useFeatureFlagEnabled } from 'posthog-js/react';
import createPersistedState from 'use-persisted-state';

import { backgroundTheme } from '~/modules/elements/layout-with-background';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';

export type BoardTab = 'christmas' | 'global';

// `null` until the player picks a tab, so the default can still follow the feature flag
const useSelectedTab = createPersistedState<BoardTab | null>('global-leaderboard-tab');

/** The board tab shown, shared (via persisted state) with screens that theme their background by it. */
export function useLeaderboardTab() {
  const isChristmasEnabled = useFeatureFlag(FeatureFlags.Christmas);
  // Read straight from PostHog: `useFeatureFlag` turns every flag on in dev and E2E, which would
  // swap the board those runs see by default
  const isChristmasDefault = useFeatureFlagEnabled(FeatureFlags.ChristmasLeaderboardDefault);
  const [selectedTab, setSelectedTab] = useSelectedTab(null);

  const tab: BoardTab = isChristmasEnabled ? (selectedTab ?? (isChristmasDefault ? 'christmas' : 'global')) : 'global';

  return { tab, setSelectedTab, isChristmasEnabled };
}

/** Background theme matching the selected board: the Christmas board brings the Christmas scene. */
export function useLeaderboardBackgroundTheme(): backgroundTheme {
  return useLeaderboardTab().tab === 'christmas' ? 'christmas' : 'regular';
}
