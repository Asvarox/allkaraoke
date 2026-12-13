import { useMemo } from 'react';

import { GAME_MODE, SingSetup, Song } from '~/interfaces';
import { calculateCoverage } from '~/modules/game-engine/game-state/helpers/calculate-coverage';
import { sumDetailedScore } from '~/modules/game-engine/game-state/helpers/calculate-score';
import {
  getTimelineRange,
  getTrackTimelineRange,
} from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import PlayersManager from '~/modules/players/players-manager';
import { useSongStats } from '~/modules/songs/stats/hooks';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import useHighScores from '~/routes/game/singing/post-game/hooks/use-high-scores';
import PostGameView from '~/routes/game/singing/post-game/post-game-view';
import { useCoffeePrompt } from '~/routes/game/singing/post-game/use-coffee-prompt';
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
  const navigate = useSmoothNavigate();
  // Stored a moment after the song ends, and never when nobody scored or saving fails; read again once it is
  const runStored = !!useSongStats(song)?.scores.some((score) => score.setup.id === singSetup.id);
  const { playerScores, scoreRange, completion } = useMemo(() => {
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
      singSetup.mode === GAME_MODE.CO_OP ? calculateCoverage(runs, range, getSongBeatLength(song)) : undefined;
    const scoreRange = getTimelineRange(
      song,
      runs.map(({ notes }) => notes),
    );
    const playerScores = PlayersManager.getPlayers().map((player) => ({
      name: player.getName(),
      playerNumber: player.number,
      detailedScore: GameState.getPlayerDetailedScore(player.number),
      scoreTimeline: GameState.getPlayerScoreTimeline(player.number, scoreRange),
      coverageData:
        team ??
        calculateCoverage(
          runs.filter((run) => run.number === player.number),
          range,
          getSongBeatLength(song),
        ),
    }));
    return { playerScores, scoreRange, completion: GameState.getSongCompletionProgress() };
  }, [song, singSetup.mode]);

  const showCoffeePrompt = useCoffeePrompt({
    completion,
    bestScore: Math.max(0, ...playerScores.map((player) => sumDetailedScore(player.detailedScore[0]))),
  });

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
        // The history opens on the latest run, which this one is once stored
        onWatchReplay={runStored ? () => navigate('history/') : undefined}
        players={playerScores}
        scoreRange={scoreRange}
        showCoffeePrompt={showCoffeePrompt}
        highScores={highScores}
      />
    </LayoutGame>
  );
}

export default PostGame;
