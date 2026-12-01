import { useFeatureFlagEnabled } from 'posthog-js/react';
import useSWR from 'swr';
import createPersistedState from 'use-persisted-state';

import { Selector } from '~/modules/elements/akui/selector';
import SmoothLink from '~/modules/elements/smooth-link';
import { CHRISTMAS_LEADERBOARD_URL, fetchBoard, LEADERBOARD_URL } from '~/modules/leaderboard/client';
import LeaderboardRow from '~/modules/leaderboard/leaderboard-row';
import ScoreboardPanel from '~/modules/scoreboard/scoreboard-panel';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';
import { songSelectionPath } from '~/routes/route-paths';
import { ChristmasPlaylistLabel } from '~/routes/sing-a-song/song-selection/components/christmas-playlist-label';

type BoardTab = 'christmas' | 'global';

const BOARD_URLS: Record<BoardTab, string> = { christmas: CHRISTMAS_LEADERBOARD_URL, global: LEADERBOARD_URL };

// `null` until the player picks a tab, so the default can still follow the feature flag
const useSelectedTab = createPersistedState<BoardTab | null>('global-leaderboard-tab');

/**
 * The global board, read straight from the cached `GET /leaderboard` projection. Deliberately
 * skipped by `useKeyboardNav`: making 50 rows keyboard-traversable would add a navigation sink that
 * TV users hit by accident, so on a TV this is a display of the top 10 and nothing more.
 *
 * In Christmas mode a tab switches it to the Christmas board (`GET /leaderboard/christmas`).
 */
function LeaderboardPanel({ className, listClassName }: { className?: string; listClassName?: string }) {
  const isChristmasEnabled = useFeatureFlag(FeatureFlags.Christmas);
  // Read straight from PostHog: `useFeatureFlag` turns every flag on in dev and E2E, which would
  // swap the board those runs see by default
  const isChristmasDefault = useFeatureFlagEnabled(FeatureFlags.ChristmasLeaderboardDefault);
  const [selectedTab, setSelectedTab] = useSelectedTab(null);

  const tab: BoardTab = isChristmasEnabled ? (selectedTab ?? (isChristmasDefault ? 'christmas' : 'global')) : 'global';

  const { data, error, isLoading } = useSWR(BOARD_URLS[tab], fetchBoard, {
    revalidateOnFocus: false,
  });

  return (
    // Same box the main menu sits in, so the panel reads as part of it rather than a bolted-on
    // widget — and the same `ScoreboardPanel` the post-game boards use, so a board looks like a board
    <ScoreboardPanel
      className={`p-4 sm:p-6 ${className ?? ''}`}
      // Passed through so a caller can trade the shared five-row list height for one of its own —
      // the tiled menu's rail is as tall as the screen and would otherwise stop a long way short.
      listClassName={listClassName}
      title="Global leaderboard"
      subtitle={isChristmasEnabled ? undefined : 'Highest scores from the last 14 days'}
      tabs={
        isChristmasEnabled && (
          // Two tabs always fit, so a plain row that splits the width replaces the scrolling one
          <Selector value={tab} onChange={(value) => setSelectedTab(value as BoardTab)} asChild>
            <div className="flex w-full gap-1">
              <Selector.Item
                value="christmas"
                size="small"
                className="min-w-0 flex-1 animate-none px-3"
                data-test="leaderboard-tab-christmas">
                <ChristmasPlaylistLabel sparkles={tab !== 'christmas'} />
              </Selector.Item>
              <Selector.Item
                value="global"
                size="small"
                className="min-w-0 flex-1 animate-none px-3"
                data-test="leaderboard-tab-global">
                Last 14 days
              </Selector.Item>
            </div>
          </Selector>
        )
      }
      isLoading={isLoading}
      error={error}
      isEmpty={data?.entries.length === 0}
      emptyMessage="No results yet"
      data-test="leaderboard-panel">
      {data?.entries.map((entry, index) => (
        // Each row opens the song list on its song. The row's own fill is translucent, so the
        // link's hover fill shows through it
        <SmoothLink
          key={`${entry.songId}-${entry.name}-${index}`}
          to={songSelectionPath(entry.songId)}
          className="block rounded-xl text-inherit no-underline transition-colors hover:bg-white/10"
          data-test="leaderboard-song-link">
          <LeaderboardRow entry={entry} position={index + 1} />
        </SmoothLink>
      ))}
    </ScoreboardPanel>
  );
}

export default LeaderboardPanel;
