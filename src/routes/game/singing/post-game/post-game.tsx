import { useMemo } from 'react';

import { GAME_MODE, SingSetup, Song } from '~/interfaces';
import { calculatePerformance } from '~/modules/game-engine/game-state/helpers/calculate-performance';
import {
  getTimelineRange,
  getTrackTimelineRange,
} from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import PlayersManager from '~/modules/players/players-manager';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import useHighScores from '~/routes/game/singing/post-game/hooks/use-high-scores';
import PostGameView from '~/routes/game/singing/post-game/post-game-view';
import LayoutGame from '~/routes/layout-game';
import { UnassignOnSongFinishedSetting } from '~/routes/settings/settings-state';

import GameState from '../../../../modules/game-engine/game-state/game-state';

interface Props {
  width: number;
  height: number;
  song: Song;
  onClickSongSelection: () => void;
  singSetup: SingSetup;
}

function PostGame({ song, width, height, onClickSongSelection, singSetup }: Props) {
  const highScores = useHighScores(song, singSetup);
  const { playerScores, scoreRange } = useMemo(() => {
    const runs = GameState.getPlayers().map((player) => ({
      number: player.getNumber(),
      track: player.getTrack(),
      notes: player.getPlayerNotes(),
    }));
    const ranges = runs.map(({ track }) => getTrackTimelineRange(song, track));
    const range = {
      startBeat: Math.min(...ranges.map((part) => part.startBeat)),
      endBeat: Math.max(...ranges.map((part) => part.endBeat)),
    };
    const team =
      singSetup.mode === GAME_MODE.CO_OP ? calculatePerformance(runs, range, getSongBeatLength(song)) : undefined;
    const scoreRange = getTimelineRange(
      song,
      runs.map(({ notes }) => notes),
    );
    const playerScores = PlayersManager.getPlayers().map((player) => ({
      name: player.getName(),
      playerNumber: player.number,
      detailedScore: GameState.getPlayerDetailedScore(player.number),
      scoreTimeline: GameState.getPlayerScoreTimeline(player.number, scoreRange),
      performanceData:
        team ??
        calculatePerformance(
          runs.filter((run) => run.number === player.number),
          range,
          getSongBeatLength(song),
        ),
    }));
    return { playerScores, scoreRange };
  }, [song, singSetup.mode]);

  return (
    <LayoutGame>
      <PostGameView
        singSetup={singSetup}
        song={song}
        width={width}
        height={height}
        onClickSongSelection={() => {
          onClickSongSelection();

          if (UnassignOnSongFinishedSetting.get()) {
            PlayersManager.getPlayers().forEach((player) => {
              if (player.input.source === 'Remote Microphone') {
                PlayersManager.removePlayer(player.number);
              }
            });
          }
        }}
        players={playerScores}
        scoreRange={scoreRange}
        highScores={highScores}
      />
    </LayoutGame>
  );
}

export default PostGame;
