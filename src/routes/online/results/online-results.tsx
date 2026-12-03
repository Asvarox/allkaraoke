import { useEffect, useMemo, useRef } from 'react';

import { DetailedScore, GAME_MODE, SingSetup, Song } from '~/interfaces';
import { sampledPerformance } from '~/modules/game-engine/game-state/helpers/calculate-performance';
import { getTrackTimelineRange } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import useViewportSize from '~/modules/hooks/use-viewport-size';
import { useIsOnlineHost } from '~/modules/online/client/hooks';
import { trackOnlineSongEnded } from '~/modules/online/client/online-analytics';
import OnlineClient from '~/modules/online/client/online-client';
import { OnlineRoomState } from '~/modules/online/protocol/types';
import { decodeScoreTimeline, trimIdleEdges } from '~/modules/online/score-timeline';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import PostGameView, { PlayerScore } from '~/routes/game/singing/post-game/post-game-view';
import LayoutGame from '~/routes/layout-game';

interface Props {
  roomState: OnlineRoomState;
  song: Song;
}

/** Animated result breakdown from the final room snapshots. No high-score step —
 * online games are not persisted to local high scores. */
function OnlineResults({ roomState, song }: Props) {
  const { width, height } = useViewportSize();
  const isHost = useIsOnlineHost();

  // Host-only songEnded, fired once this results screen is reached.
  const endedTrackedRef = useRef(false);
  useEffect(() => {
    if (isHost && !endedTrackedRef.current) {
      endedTrackedRef.current = true;
      trackOnlineSongEnded(roomState, song);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once per results mount, not on every roomState broadcast
  }, []);

  const singSetup = useMemo<SingSetup>(
    () => ({
      id: `online-${roomState.roomCode}-${roomState.chart?.hash ?? 'song'}`,
      players: (roomState.finalResults ?? []).map((result) => ({ number: result.playerNumber, track: 0 })),
      mode: GAME_MODE.DUEL,
      tolerance: roomState.tolerance,
    }),
    [roomState.roomCode, roomState.chart?.hash, roomState.tolerance, roomState.finalResults],
  );

  const { players, scoreRange } = useMemo(() => {
    const results = roomState.finalResults ?? [];
    const withTimelines = results.filter((result) => result.scoreTimeline);
    // Trimmed together, so every line keeps starting and ending at the same moment of the song.
    const full = withTimelines.map((result) => decodeScoreTimeline(result.scoreTimeline!));
    const { timelines, startProgress, endProgress } = trimIdleEdges(full);
    const range = getTrackTimelineRange(song, song.mergedTrack);
    const length = range.endBeat - range.startBeat;
    const performances = full.map((timeline) =>
      sampledPerformance(song.mergedTrack, range, timeline, getSongBeatLength(song)),
    );

    const players: PlayerScore[] = results.map((result) => ({
      name: result.name,
      playerNumber: result.playerNumber,
      detailedScore: result.detailedScore as [DetailedScore, DetailedScore],
      scoreTimeline: timelines[withTimelines.indexOf(result)],
      performanceData: performances[withTimelines.indexOf(result)],
    }));
    return {
      players,
      scoreRange: {
        startBeat: range.startBeat + length * startProgress,
        endBeat: range.startBeat + length * endProgress,
      },
    };
  }, [roomState.finalResults, song]);

  return (
    <LayoutGame>
      <PostGameView
        song={song}
        width={width}
        height={height}
        onClickSongSelection={() => OnlineClient.send.room.returnToLobby()}
        players={players}
        scoreRange={scoreRange}
        singSetup={singSetup}
        highScores={[]}
        highScoresEnabled={false}
        cameraEnabled={false}
        data-test="online-results"
      />
    </LayoutGame>
  );
}

export default OnlineResults;
