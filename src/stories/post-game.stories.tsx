import { Meta, StoryObj } from '@storybook/react-vite';
import { ComponentProps } from 'react';
import { expect, userEvent } from 'storybook/test';
import { ValuesType } from 'utility-types';

import { DetailedScore, GAME_MODE, SingSetup } from '~/interfaces';
import { sampledCoverage } from '~/modules/game-engine/game-state/helpers/calculate-coverage';
import {
  MAX_POINTS,
  beatsToPoints,
  emptyDetailedScore,
  multiplyDetailedScore,
  sumDetailedScore,
} from '~/modules/game-engine/game-state/helpers/calculate-score';
import {
  ScoreTimeline,
  SCORE_TIMELINE_SAMPLES,
  getTrackTimelineRange,
} from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import useViewportSize from '~/modules/hooks/use-viewport-size';
import { PlayerNumber } from '~/modules/players/player-number';
import convertTxtToSong from '~/modules/songs/utils/convert-txt-to-song';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import tuple from '~/modules/utils/tuple';
import PostGameView, { PlayerScore } from '~/routes/game/singing/post-game/post-game-view';
import { PostGameBackground } from '~/stories/post-game-background';

import song from '../../public/songs/2-plus-1-chodz-pomaluj-moj-swiat.txt?raw';

interface StoryArgs {
  playerNum: number;
  player0Score: number;
  player1Score: number;
  player2Score: number;
  player3Score: number;
  player4Score: number;
  player5Score: number;
  gameMode: ValuesType<typeof GAME_MODE>;
  highScoresEnabled: boolean;
  cameraEnabled: boolean;
  coffeePrompt: boolean;
}

/**
 * A plausible run through the song for the results reveal to animate: each player sings in uneven
 * bursts (a deterministic wobble off their player number, so the lines cross and the board reorders)
 * and lands exactly on `finalScore` at the end. The real screen gets this from the player's notes.
 */
function fakeScoreTimeline(finalScore: DetailedScore, playerNumber: number): ScoreTimeline {
  const samples = SCORE_TIMELINE_SAMPLES;

  const weights = new Array(samples).fill(0).map((_, sample) => {
    const phase = (sample / samples) * Math.PI * 2;
    return 1 + 0.9 * Math.sin(phase * (2 + playerNumber) + playerNumber * 1.7);
  });

  const total = weights.reduce((sum, weight) => sum + weight, 0);

  let running = 0;
  return [
    emptyDetailedScore(),
    ...weights.map((weight) => {
      running += weight / total;
      return multiplyDetailedScore(finalScore, running);
    }),
  ];
}

// More on component templates: https://storybook.js.org/docs/react/writing-stories/introduction#using-args
const Template = (args: StoryArgs) => {
  const { width, height } = useViewportSize();
  const chart = convertTxtToSong(song);
  const range = getTrackTimelineRange(chart, chart.mergedTrack);

  const singSetup: SingSetup = {
    tolerance: 2,
    players: new Array(args.playerNum).fill(0).map((_t, i) => ({ number: i as PlayerNumber, track: 0 })),
    id: 'storybook-id',
    mode: args.gameMode,
  };

  const maxPoints: DetailedScore = {
    freestyle: 10,
    rap: 10,
    rapstar: 0,
    star: 90,
    normal: 705,
    perfect: 375,
    vibrato: 187.5,
  };

  const pointsPerBeat = MAX_POINTS / sumDetailedScore(maxPoints);

  const maxScores = beatsToPoints(maxPoints, pointsPerBeat);
  const players: PlayerScore[] = new Array(args.playerNum).fill(0).map((_t, i) => {
    const playerNum = i as PlayerNumber;

    const finalScore: DetailedScore = {
      freestyle: ((args[`player${playerNum}Score`] * 3) / 100) * maxPoints.freestyle * pointsPerBeat,
      rap: ((args[`player${playerNum}Score`] * 2) / 100 / 2) * maxPoints.rap * pointsPerBeat,
      rapstar: 0,
      star: (args[`player${playerNum}Score`] / 100 / 3) * maxPoints.star * pointsPerBeat,
      normal: ((args[`player${playerNum}Score`] * 4) / 100 / 4) * maxPoints.normal * pointsPerBeat,
      perfect: (args[`player${playerNum}Score`] / 100 / 5) * maxPoints.perfect * pointsPerBeat,
      vibrato: (args[`player${playerNum}Score`] / 100 / 6) * maxPoints.vibrato * pointsPerBeat,
    };

    const scoreTimeline = fakeScoreTimeline(finalScore, playerNum);
    return {
      name: `Player #${i + 1}`,
      playerNumber: playerNum,
      detailedScore: tuple([finalScore, maxScores]),
      scoreTimeline,
      coverageData: sampledCoverage(chart.mergedTrack, range, scoreTimeline, getSongBeatLength(chart)),
    };
  });

  return (
    <PostGameView
      singSetup={singSetup}
      players={players}
      width={width}
      height={height}
      onClickSongSelection={() => undefined}
      highScoresEnabled={args.highScoresEnabled}
      cameraEnabled={args.cameraEnabled}
      showCoffeePrompt={args.coffeePrompt}
      song={chart}
      highScores={[
        {
          singSetupId: 'some-other-sings1',
          name: players[0].name,
          date: '2022-10-10',
          score: 2_400_000,
        },
        {
          singSetupId: 'some-other-sings2',
          name: players[0].name,
          date: '2022-10-10',
          score: 2_400_000,
        },
        {
          singSetupId: 'some-other-sings3',
          name: players[0].name,
          date: '2022-10-10',
          score: 2_400_000,
        },
        {
          singSetupId: 'some-other-sings3',
          name: players[0].name,
          date: '2022-10-10',
          score: 2_400_000,
        },
        {
          singSetupId: 'storybook-id',
          name: players[0].name,
          score: sumDetailedScore(players[0].detailedScore[1]),
          date: '2022-10-11',
        },
      ]}
    />
  );
};

// More on default export: https://storybook.js.org/docs/react/writing-stories/introduction#default-export
const meta = {
  title: 'Game/Post Game/Results',
  component: Template,
  // More on argTypes: https://storybook.js.org/docs/react/api/argtypes
  argTypes: {
    gameMode: {
      control: 'radio',
      options: [GAME_MODE.DUEL, GAME_MODE.PASS_THE_MIC, GAME_MODE.CO_OP],
    },
    playerNum: { control: { type: 'range', min: 1, max: 4, step: 1 } },
    player0Score: { control: 'range', min: 0, max: 100 },
    player1Score: { control: 'range', min: 0, max: 100 },
    player2Score: { control: 'range', min: 0, max: 100 },
    player3Score: { control: 'range', min: 0, max: 100 },
  },
  args: {
    gameMode: GAME_MODE.DUEL,
    playerNum: 2,
    player0Score: 68,
    player1Score: 69,
    player2Score: 70,
    player3Score: 71,
    highScoresEnabled: true,
    cameraEnabled: true,
    coffeePrompt: false,
  },
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <PostGameBackground>
        <Story />
      </PostGameBackground>
    ),
  ],
} as Meta<ComponentProps<typeof Template>>;

type Story = StoryObj<typeof meta>;

export const PostGameStory: Story = {
  play: async ({ canvas }) => {
    await expect(await canvas.findByTestId('highscores-button', undefined, { timeout: 20_000 })).toBeVisible();
  },
};

export const NoteCoverageStory: Story = {
  play: async ({ canvas }) => {
    const scores = canvas.getByRole('button', { name: 'Show scores' });
    const coverage = canvas.getByRole('button', { name: 'Singing accuracy' });
    await expect(scores).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(coverage);
    await expect(scores).toHaveAttribute('aria-pressed', 'false');
    await expect(coverage).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByText('Singing accuracy', { exact: true })).toBeVisible();
    for (const timestamp of ['0:01', '1:00', '2:00', '3:00']) {
      await expect(canvas.getByText(timestamp, { exact: true })).toBeVisible();
    }
    await expect(await canvas.findByTestId('highscores-button', undefined, { timeout: 20_000 })).toBeVisible();
    await expect(canvas.getByText('Singing accuracy', { exact: true })).toBeVisible();
    await expect(canvas.getByRole('table', { name: /Chart data for singing accuracy/ })).toHaveTextContent(
      'Missed note time',
    );
  },
};

/** How the online results screen renders it: no high-score step, no camera roll. */
export const OnlinePostGameStory: Story = {
  args: {
    highScoresEnabled: false,
    cameraEnabled: false,
  },
  play: async ({ canvas }) => {
    // Wait for the results animation to finish before the "Next"/highscores button is clickable.
    const nextButton = await canvas.findByTestId('highscores-button', undefined, { timeout: 20_000 });
    await expect(nextButton).toBeVisible();

    await userEvent.click(nextButton);

    // With highScoresEnabled=false, clicking through must call onClickSongSelection directly rather
    // than advancing to the local-only high-scores step.
    await expect(canvas.queryByTestId('highscores-container')).not.toBeInTheDocument();
  },
};

export default meta;

export const WithCoffeePrompt: Story = {
  args: { coffeePrompt: true },
  tags: ['no-screenshot'],
  play: async ({ canvas }) => {
    await expect(await canvas.findByTestId('coffee-prompt')).toBeVisible();
  },
};
