import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { SingSetup, Song } from '~/interfaces';
import { Flag } from '~/modules/elements/flag';
import { fetchSongBoard, songBoardUrl } from '~/modules/leaderboard/client';
import { getPrefilledCountry, getPrefilledName } from '~/modules/leaderboard/identity';
import { getLiveStanding } from '~/modules/leaderboard/live-standing';
import { hasLeaderboard } from '~/modules/leaderboard/qualifies';
import { BoardEntry } from '~/modules/leaderboard/types';
import { useLivePlayerScore } from '~/modules/online/client/live-leaderboard';
import PlayersManager from '~/modules/players/players-manager';
import LiveScoreboard, { LiveScoreboardRow } from '~/modules/scoreboard/live-scoreboard';

interface Props {
  song: Song;
  singSetup: SingSetup;
}

const flag = (country: string | null) => (
  <Flag isocode={country || 'un'} className="h-[1em] w-[1.5em] shrink-0 object-cover" />
);

const boardRow = (entry: BoardEntry, position: number): LiveScoreboardRow => ({
  id: `${entry.name}-${entry.score}-${entry.createdAt}`,
  position,
  marker: flag(entry.country),
  name: entry.name,
  score: entry.score,
  isSelf: false,
  'data-test': 'solo-leaderboard-entry',
});

interface StandingProps {
  songId: string;
  /** 1-based, the way a sing setup carries it. */
  tolerance: number;
  instrumental?: boolean;
  /** The run's score right now. */
  score: number;
  /** The player slot's name — the name the device shares scores under wins when it has one. */
  playerName: string;
}

/**
 * A run ranked live against the song's global board at one difficulty: the rank the score would take,
 * with the runs right above and below it.
 *
 * The board is fetched as a window around a score — `anchor`, starting at zero, i.e. the bottom of the
 * board. A sung score only climbs, so the window is replaced only once it overtakes the window's top row.
 */
export function SoloLeaderboardStanding({ songId, tolerance, instrumental, score, playerName }: StandingProps) {
  const [anchor, setAnchor] = useState(0);

  const { data, isValidating } = useSWR(
    hasLeaderboard(tolerance) ? songBoardUrl({ songId, tolerance, score: anchor, instrumental }) : null,
    fetchSongBoard,
    // The previous window stays up while the next one loads, so the box does not blink out mid-song
    { revalidateOnFocus: false, keepPreviousData: true },
  );

  const standing = data && data.total > 0 ? getLiveStanding(data, score) : null;
  // Not while a window is loading: the score keeps climbing, and each step would be a fetch of its own
  const shouldReanchor = !!standing?.outsideWindow && !isValidating;

  useEffect(() => {
    if (shouldReanchor) setAnchor(score);
  }, [shouldReanchor, score]);

  if (!standing) return null;

  // Under the name and flag the device shares scores with, the way it will appear on the board
  const self: LiveScoreboardRow = {
    id: 'self',
    position: standing.position,
    marker: flag(getPrefilledCountry() || null),
    name: getPrefilledName(playerName).trim() || 'You',
    score,
    isSelf: true,
    'data-test': 'solo-leaderboard-self',
  };

  return (
    <LiveScoreboard
      data-test="solo-leaderboard"
      rows={[
        ...(standing.above ? [boardRow(standing.above, standing.position - 1)] : []),
        self,
        // The player takes this row's place, pushing it one down
        ...(standing.below ? [boardRow(standing.below, standing.position + 1)] : []),
      ]}
    />
  );
}

/** {@link SoloLeaderboardStanding} for the one local singer, read live from the game engine. */
function SoloLeaderboardOverlay({ song, singSetup }: Props) {
  const playerNumber = singSetup.players[0]?.number;
  const score = useLivePlayerScore(playerNumber) ?? 0;
  const player = playerNumber !== undefined ? PlayersManager.getPlayer(playerNumber) : undefined;
  // A slot never named shows as "Player #1", which is not who the box is about
  const playerName = player && !player.isDefaultName() ? player.getName() : '';

  return (
    <SoloLeaderboardStanding
      songId={song.id}
      tolerance={singSetup.tolerance}
      instrumental={singSetup.instrumental}
      score={score}
      playerName={playerName}
    />
  );
}

export default SoloLeaderboardOverlay;
