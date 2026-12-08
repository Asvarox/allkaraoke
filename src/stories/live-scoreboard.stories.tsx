import { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { useEffect } from 'react';
import { SWRConfig } from 'swr';

import { MAX_POINTS } from '~/consts';
import GameState from '~/modules/game-engine/game-state/game-state';
import { SONG_BOARD_NEIGHBOURS } from '~/modules/leaderboard/consts';
import { BoardEntry, SongBoardResponse } from '~/modules/leaderboard/types';
import OnlineClient from '~/modules/online/client/online-client';
import { LeaderboardEntry } from '~/modules/online/protocol/types';
import { PlayerNumber } from '~/modules/players/player-number';
import { SoloLeaderboardStanding } from '~/routes/game/singing/solo-leaderboard-overlay';
import LeaderboardOverlay from '~/routes/online/singing/leaderboard-overlay';

interface SoloArgs {
  score: number;
  boardSize: number;
  tolerance: number;
  playerName: string;
}

const SONG_ID = 'storybook-song';

const NAMES = [
  ['Lydia', 'us'],
  ['Baaarb', 'br'],
  ['Mari', 'es'],
  ['Tessa', 'de'],
  ['Kasia_sings', 'pl'],
  ['nordlys', 'no'],
  ['DJ Pancake', 'nl'],
  ['Yui', 'jp'],
] as const;

/** Spread evenly from just under the maximum down to a tenth of it, so every slider stop has neighbours. */
const makeBoard = (size: number, tolerance: number): BoardEntry[] =>
  Array.from({ length: size }, (_, index) => ({
    name: `${NAMES[index % NAMES.length][0]} ${index + 1}`,
    country: NAMES[index % NAMES.length][1],
    score: Math.round(MAX_POINTS * (0.95 - (0.85 * index) / Math.max(1, size - 1))),
    artist: 'Queen',
    title: 'Bohemian Rhapsody',
    songId: SONG_ID,
    tolerance,
    createdAt: Date.now() - (index + 1) * 26 * 60 * 60 * 1000,
  }));

/** Read by the MSW handler, which is registered once while the board is a control that changes. */
let currentBoard: BoardEntry[] = [];

/** Answers like the Worker: the rows either side of where `score` would land. */
const songBoardHandler = http.get('/leaderboard-song', ({ request }) => {
  const score = Number(new URL(request.url).searchParams.get('score') ?? 0);
  const position = currentBoard.filter((entry) => entry.score >= score).length + 1;
  const offset = Math.max(0, position - 1 - SONG_BOARD_NEIGHBOURS);
  const response: SongBoardResponse = {
    entries: currentBoard.slice(offset, offset + SONG_BOARD_NEIGHBOURS * 2),
    total: currentBoard.length,
    startPosition: offset + 1,
    position,
  };
  return HttpResponse.json(response);
});

/**
 * The standings box in the top-right corner of the singing screen, in both the places it shows up: a
 * solo run against the song's leaderboard, and an online room. Side by side so the two can be compared.
 */
export default {
  title: 'Game/Singing/Live Scoreboard',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

/**
 * What a lone singer sees. Drag `score` to sing up (or down) the board; past the edge of the fetched
 * window it asks for the next one, as it does mid-song.
 */
export const Solo: StoryObj<SoloArgs> = {
  argTypes: {
    score: { control: { type: 'range', min: 0, max: MAX_POINTS, step: 5_000 } },
    boardSize: { control: { type: 'range', min: 0, max: 300, step: 1 } },
    tolerance: { options: [3, 2, 1], control: { type: 'radio', labels: { 1: 'Hard', 2: 'Medium', 3: 'Easy' } } },
    playerName: { control: 'text' },
  },
  args: {
    score: 1_200_000,
    boardSize: 120,
    tolerance: 2,
    playerName: 'Player #1',
  },
  beforeEach({ msw }) {
    msw.use(songBoardHandler);
  },
  render: ({ score, boardSize, tolerance, playerName }) => {
    currentBoard = makeBoard(boardSize, tolerance);
    const boardKey = `${boardSize}-${tolerance}`;

    return (
      <div className="h-screen w-screen bg-gray-900">
        {/* A fresh cache per board, so changing its size refetches instead of showing the last one */}
        <SWRConfig key={boardKey} value={{ provider: () => new Map() }}>
          <SoloLeaderboardStanding songId={SONG_ID} tolerance={tolerance} score={score} playerName={playerName} />
        </SWRConfig>
      </div>
    );
  },
};

interface OnlineArgs {
  singers: number;
  yourScore: number;
  rival1Score: number;
  rival2Score: number;
  rival3Score: number;
}

const RIVALS = ['Baaarb', 'Kasia_sings', 'DJ Pancake'];

/** Fed through the room's own leaderboard channel, ranked the way the room ranks it. */
function OnlineTemplate({ singers, yourScore, rival1Score, rival2Score, rival3Score }: OnlineArgs) {
  const selfId = OnlineClient.getParticipantId();

  useEffect(() => {
    // Another story may have left a game "playing", whose score would stand in for yours
    GameState.resetSingSetup();
  }, []);

  useEffect(() => {
    const rivalScores = [rival1Score, rival2Score, rival3Score];
    const board: LeaderboardEntry[] = [
      { participantId: selfId, name: 'You', playerNumber: 0 as PlayerNumber, score: yourScore },
      ...RIVALS.slice(0, singers - 1).map((name, index) => ({
        participantId: name,
        name,
        playerNumber: (index + 1) as PlayerNumber,
        score: rivalScores[index],
      })),
    ].sort((a, b) => b.score - a.score);
    OnlineClient.subscriptions.handlePublish('leaderboard', board);
  }, [selfId, singers, yourScore, rival1Score, rival2Score, rival3Score]);

  return (
    <div className="h-screen w-screen bg-gray-900">
      <LeaderboardOverlay />
    </div>
  );
}

const scoreControl = { control: { type: 'range', min: 0, max: MAX_POINTS, step: 5_000 } } as const;

/** What each singer in an online room sees: everyone in the room, ranked. */
export const Online: StoryObj<OnlineArgs> = {
  argTypes: {
    singers: { control: { type: 'range', min: 1, max: 4, step: 1 } },
    yourScore: scoreControl,
    rival1Score: scoreControl,
    rival2Score: scoreControl,
    rival3Score: scoreControl,
  },
  args: {
    singers: 4,
    yourScore: 1_200_000,
    rival1Score: 1_500_000,
    rival2Score: 900_000,
    rival3Score: 400_000,
  },
  render: (args) => <OnlineTemplate {...args} />,
};
