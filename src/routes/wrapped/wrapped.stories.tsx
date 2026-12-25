import { Meta, StoryObj } from '@storybook/react-vite';
import dayjs from 'dayjs';

import { withAppBackground } from '~/stories/app-background';

import { StillContext } from './elements/still-context';
import { CatalogueFacts } from './game-facts';
import { WrappedSong, WrappedStats } from './stats/compute-wrapped';
import { WrappedStart } from './wrapped-menus';
import { WrappedView } from './wrapped-view';

type Story = StoryObj<typeof WrappedView>;

const song = (artist: string, title: string, video: string): WrappedSong => ({ id: title, artist, title, video });

const dreams = song('Fleetwood Mac', 'Dreams', 'mrZRURcb1cM');
const dontStop = song('Queen', "Don't Stop Me Now", 'HgzGwKwLmgM');

const stats: WrappedStats = {
  runs: 142,
  uniqueSongs: 87,
  minutes: 492,
  points: 214_381_402,
  nights: 31,
  streak: 4,
  months: [9, 4, 6, 11, 8, 31, 14, 7, 5, 12, 10, 25],
  hours: [14, 6, 2, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 3, 4, 2, 5, 9, 14, 19, 24, 22, 8, 6],
  latest: { endedAt: dayjs('2026-06-14T02:47'), song: dreams },
  binge: { runs: 23, startedAt: dayjs('2026-06-13T20:12'), endedAt: dayjs('2026-06-14T00:47') },
  artists: [
    { name: 'Fleetwood Mac', runs: 14, songs: 6 },
    { name: 'Queen', runs: 11, songs: 5 },
    { name: 'ABBA', runs: 9, songs: 7 },
    { name: 'Florence + the Machine', runs: 6, songs: 3 },
    { name: 'Lady Gaga', runs: 5, songs: 4 },
  ],
  topSong: { song: dreams, runs: 9 },
  best: { song: dontStop, name: 'Alex', score: 2_914_302, date: dayjs('2026-10-03T21:14'), tolerance: 1 },
  comeback: { song: dontStop, name: 'Sam', from: 804_112, to: 1_916_540, attempts: 3 },
  rivalry: { names: ['Alex', 'Sam'], wins: [12, 9], meetings: 21 },
  era: {
    medianYear: 1994,
    oldest: { song: song('Bobby Darin', 'Beyond the Sea', 'm8OlDPqYBLw'), year: 1959 },
    decades: [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((decade, index) => ({
      decade,
      runs: [1, 4, 24, 31, 28, 22, 19, 13][index],
    })),
  },
  languages: [
    { name: 'English', runs: 104 },
    { name: 'Polish', runs: 21 },
    { name: 'Spanish', runs: 9 },
    { name: 'French', runs: 5 },
    { name: 'Japanese', runs: 3 },
  ],
  walkouts: { runs: 7, song: song('Queen', 'Bohemian Rhapsody', 'fJ9rUzIMcZQ') },
  archetype: {
    id: 'marathoner',
    name: 'Marathon singer',
    description: 'You like long sessions, with many songs in a row.',
  },
};

const catalogue: CatalogueFacts = { before: 5368, after: 8531, added: 3163 };

/** In `buildSlides` order, with the summary last */
const slideAt = (initialSlide: number): Story => ({ args: { initialSlide } });

export default {
  title: 'Game/Wrapped',
  component: WrappedView,
  decorators: [withAppBackground],
  parameters: { layout: 'fullscreen' },
  args: { stats, catalogue, still: true, onSing: () => undefined, onExit: () => undefined },
} satisfies Meta<typeof WrappedView>;

export const Playing: Story = { args: { still: false }, tags: ['no-screenshot'] };
export const Start: Story = {
  render: ({ onExit, still }) => (
    <StillContext value={still}>
      <WrappedStart onStart={() => undefined} onExit={onExit} />
    </StillContext>
  ),
};
export const Totals = slideAt(0);
export const Months = slideAt(1);
export const Hours = slideAt(2);
export const LongestSession = slideAt(3);
export const TopArtists = slideAt(4);
export const TopSong = slideAt(5);
export const BestScore = slideAt(6);
export const Improvement = slideAt(7);
export const HeadToHead = slideAt(8);
export const Decades = slideAt(9);
export const Languages = slideAt(10);
export const Unfinished = slideAt(11);
export const SingingStyle = slideAt(12);
export const NewSongs = slideAt(13);
export const NewFeatures = slideAt(14);
export const Summary = slideAt(15);
