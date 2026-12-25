import songStats from '~/routes/landing-page/song-stats.json';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

/** `songs` in `song-stats.json` as of 1 January 2026, from its git history */
const SONGS_AT_YEAR_START = 5368;

// Not to count next year's songs once January comes
const addedAfterYearEnd = Object.entries(songStats.additionsPerDay)
  .filter(([day]) => Number(day.slice(0, 4)) > WRAPPED_YEAR)
  .reduce((total, [, count]) => total + count, 0);

const songsAtYearEnd = songStats.songs - addedAfterYearEnd;

export interface CatalogueFacts {
  before: number;
  after: number;
  added: number;
}

export const catalogueFacts: CatalogueFacts = {
  before: SONGS_AT_YEAR_START,
  after: songsAtYearEnd,
  added: songsAtYearEnd - SONGS_AT_YEAR_START,
};

/** What players got during the year, oldest first. Leaves out anything still behind a feature flag */
export const newFeatures = [
  { month: 'May', name: 'Singing history', description: 'See every song you sang and your scores' },
  { month: 'July', name: 'Phone as a remote', description: 'Use the menus from your phone' },
  { month: 'September', name: 'Global leaderboards', description: 'Compare your scores with players around the world' },
  { month: 'September', name: 'Sing online', description: 'Sing with friends remotely' },
  { month: 'October', name: 'Volume control', description: 'Change the volume from the toolbar' },
  { month: 'November', name: 'Lyrics in song previews', description: 'Read the lyrics before you pick a song' },
  { month: 'December', name: 'Pitch replay', description: 'See which notes you hit, line by line' },
];
