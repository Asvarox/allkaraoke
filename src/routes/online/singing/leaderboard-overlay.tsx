import { PlayerColorDot } from '~/modules/elements/player-color-dot';
import { useLiveOnlineLeaderboard } from '~/modules/online/client/live-leaderboard';
import OnlineClient from '~/modules/online/client/online-client';
import LiveScoreboard from '~/modules/scoreboard/live-scoreboard';

/** The live leaderboard. Other singers' scores arrive throttled from the room, and the scoreboard
 * smooths them out; your own comes from your own game, so it moves as you sing
 * (see `useLiveOnlineLeaderboard`). */
function LeaderboardOverlay() {
  const leaderboard = useLiveOnlineLeaderboard();
  const selfId = OnlineClient.getParticipantId();

  return (
    <LiveScoreboard
      data-test="online-leaderboard"
      rows={leaderboard.map((entry, index) => ({
        id: entry.participantId,
        position: index + 1,
        marker: <PlayerColorDot number={entry.playerNumber} />,
        name: entry.name,
        score: entry.score,
        isSelf: entry.participantId === selfId,
        'data-test': `online-leaderboard-entry-${entry.playerNumber}`,
      }))}
    />
  );
}

export default LeaderboardOverlay;
