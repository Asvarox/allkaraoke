import { Decorator, Meta, StoryObj } from '@storybook/react-vite';

import { GAME_MODE, NotesSection, Section, SongPreview } from '~/interfaces';
import useKeyboardNav, { KeyboardNavContext } from '~/modules/hooks/use-keyboard-nav';
import { PerformanceRecording } from '~/modules/songs/stats/performance-recording';
import { withAppBackground } from '~/stories/app-background';

import { HistoryPageView } from './history-page-view';
import { PlayHistoryGroup } from './use-play-history';

function createSong(id: string, title: string, artist: string, video: string): SongPreview {
  return {
    shortId: Number(id.replace(/\D/g, '')) || 1,
    id,
    title,
    artist,
    video,
    tracksCount: 1,
    tracks: [{ name: 'Lead', start: 0 }],
    search: `${artist} ${title}`,
    lastUpdate: undefined,
    author: undefined,
    authorUrl: undefined,
    genre: undefined,
    year: undefined,
    edition: undefined,
    language: ['en'],
    sourceUrl: undefined,
    duration: 240,
    videoGap: 0,
    previewStart: 10,
    previewEnd: 25,
    gap: 0,
    bpm: 120,
    realBpm: 120,
    volume: undefined,
    manualVolume: undefined,
    artistOrigin: undefined,
    local: false,
  };
}

const GAP = 4000;
/** 120 bpm, four beats to the bar */
const BEAT_LENGTH = 125;
const LYRICS = ['Some', 'times ', 'I ', 'sing ', 'it ', 'right'];

const lines: NotesSection[] = Array.from({ length: 12 }, (_, lineIndex) => ({
  type: 'notes',
  start: lineIndex * 16,
  notes: LYRICS.map((lyrics, noteIndex) => ({
    start: lineIndex * 16 + noteIndex * 2,
    length: 2,
    pitch: 60 + ((lineIndex + noteIndex * 3) % 7),
    type: noteIndex === 3 ? 'star' : 'normal',
    lyrics,
  })),
}));
const sections: Section[] = lines;

/** In video time. Sings most lines well, drifts low on every fourth one and skips the last notes of every fifth */
const sing = (pitchShift: number) => {
  const timestamps: number[] = [];
  const frequencies: number[] = [];
  lines.forEach((line, lineIndex) =>
    line.notes.forEach((note, noteIndex) => {
      if (lineIndex % 5 === 4 && noteIndex > 2) return;
      const offset = lineIndex % 4 === 2 && noteIndex % 2 ? -3 : 0;
      for (let time = note.start * BEAT_LENGTH + 10; time < (note.start + note.length) * BEAT_LENGTH; time += 16) {
        const wobble = Math.sin(time / 40) * 0.2;
        timestamps.push(time + GAP);
        frequencies.push(440 * 2 ** ((note.pitch + offset + wobble + pitchShift - 69) / 12));
      }
    }),
  );
  return { timestamps, frequencies };
};

const recording: PerformanceRecording = {
  version: 1,
  recordedAt: '2026-06-27T20:15:00.000Z',
  scoringVersion: 1,
  song: {
    id: 'history-song-1',
    lastUpdate: undefined,
    artist: 'Fleetwood Mac',
    title: 'Dreams',
    video: 'mrZRURcb1cM',
    gap: GAP,
    bpm: 120,
    bar: 4,
  },
  setup: { id: 'setup', mode: GAME_MODE.DUEL, tolerance: 1, instrumental: false },
  tracks: [{ sections }],
  singers: [
    { name: 'Alex', playerNumber: 0, trackIndex: 0, inputLag: 0, ...sing(0) },
    { name: 'Sam', playerNumber: 1, trackIndex: 0, inputLag: 0, ...sing(-12) },
  ],
};

const loadedGroups: PlayHistoryGroup[] = [
  {
    label: 'Today',
    entries: [
      {
        songKey: 'fleetwood-dreams',
        song: createSong('history-song-1', 'Dreams', 'Fleetwood Mac', 'mrZRURcb1cM'),
        date: '2026-06-27T20:15:00.000Z',
        progress: 1,
        mode: GAME_MODE.DUEL,
        scores: [
          { name: 'Alex', score: 842_000 },
          { name: 'Sam', score: 816_000 },
        ],
        recordingId: 'recording-1',
      },
      {
        songKey: 'deleted-track',
        song: null,
        date: '2026-06-27T19:40:00.000Z',
        progress: 0.62,
        mode: GAME_MODE.PASS_THE_MIC,
        scores: [{ name: 'Jamie', score: 488_000 }],
      },
      {
        songKey: 'queen-dont-stop',
        song: createSong('history-song-2', "Don't Stop Me Now", 'Queen', 'HgzGwKwLmgM'),
        date: '2026-06-27T18:10:00.000Z',
        progress: 1,
        mode: GAME_MODE.CO_OP,
        scores: [{ name: 'Chris & Pat', score: 1_340_000 }],
      },
    ],
  },
];

/** The page's controls register with the keyboard nav its route sets up */
const withKeyboardNav: Decorator = (Story) => {
  const { register } = useKeyboardNav({ direction: 'horizontal-vertical' });
  return (
    <KeyboardNavContext value={register}>
      <Story />
    </KeyboardNavContext>
  );
};

export default {
  title: 'Game/History',
  component: HistoryPageView,
  decorators: [withKeyboardNav, withAppBackground],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof HistoryPageView>;

type Story = StoryObj<typeof HistoryPageView>;

const [recorded, deleted, unrecorded] = loadedGroups[0].entries;
const noop = () => undefined;

export const Loading: Story = {
  render: () => (
    <HistoryPageView groups={[]} loading selected={undefined} onSelect={noop} recording={undefined} onBack={noop} />
  ),
};

// Without the video, whose embed would look different in every screenshot
export const Recorded: Story = {
  render: () => (
    <HistoryPageView
      groups={loadedGroups}
      loading={false}
      selected={recorded}
      onSelect={noop}
      recording={{ ...recording, song: { ...recording.song, video: '' } }}
      onBack={noop}
    />
  ),
};

export const RecordedWithVideo: Story = {
  render: () => (
    <HistoryPageView
      groups={loadedGroups}
      loading={false}
      selected={recorded}
      onSelect={noop}
      recording={recording}
      onBack={noop}
    />
  ),
  // A live YouTube embed
  tags: ['no-screenshot'],
};

export const NotRecorded: Story = {
  render: () => (
    <HistoryPageView
      groups={loadedGroups}
      loading={false}
      selected={unrecorded}
      onSelect={noop}
      recording={null}
      onBack={noop}
    />
  ),
};

export const DeletedSong: Story = {
  render: () => (
    <HistoryPageView
      groups={loadedGroups}
      loading={false}
      selected={deleted}
      onSelect={noop}
      recording={null}
      onBack={noop}
    />
  ),
};

export const Empty: Story = {
  render: () => (
    <HistoryPageView
      groups={[]}
      loading={false}
      selected={undefined}
      onSelect={noop}
      recording={undefined}
      onBack={noop}
    />
  ),
};
