import createPersistedState from 'use-persisted-state';

import { backgroundTheme } from '~/modules/elements/layout-with-background';

export type BoardTab = 'christmas' | 'global';

// `null` until the player picks a tab, so the Christmas board stays the default
const useSelectedTab = createPersistedState<BoardTab | null>('global-leaderboard-tab');

/** The board tab shown, shared (via persisted state) with screens that theme their background by it. */
export function useLeaderboardTab() {
  const [selectedTab, setSelectedTab] = useSelectedTab(null);
  const tab: BoardTab = selectedTab ?? 'christmas';

  return { tab, setSelectedTab };
}

/** Background theme matching the selected board: the Christmas board brings the Christmas scene. */
export function useLeaderboardBackgroundTheme(): backgroundTheme {
  return useLeaderboardTab().tab === 'christmas' ? 'christmas' : 'regular';
}
