import createPersistedState from 'use-persisted-state';

import { backgroundTheme } from '~/modules/elements/layout-with-background';
import useChristmasEnabled from '~/modules/utils/use-christmas-enabled';

export type BoardTab = 'christmas' | 'global';

// `null` until the player picks a tab, so the default can still follow the feature flag
const useSelectedTab = createPersistedState<BoardTab | null>('global-leaderboard-tab');

/** The board tab shown, shared (via persisted state) with screens that theme their background by it. */
export function useLeaderboardTab() {
  const isChristmasEnabled = useChristmasEnabled();
  const [selectedTab, setSelectedTab] = useSelectedTab(null);

  const tab: BoardTab = isChristmasEnabled ? (selectedTab ?? 'christmas') : 'global';

  return { tab, setSelectedTab, isChristmasEnabled };
}

/** Background theme matching the selected board: the Christmas board brings the Christmas scene. */
export function useLeaderboardBackgroundTheme(): backgroundTheme {
  return useLeaderboardTab().tab === 'christmas' ? 'christmas' : 'regular';
}
