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

/** The year the player runs out of songs, at as many new ones a year as they sang in this one */
export const getFinishYear = (songsInGame: number, songsSung: number) =>
  WRAPPED_YEAR + Math.ceil(Math.max(0, songsInGame - songsSung) / songsSung);
