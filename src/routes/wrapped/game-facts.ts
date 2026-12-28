import songStats from '~/routes/landing-page/song-stats.json';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

/** `songs` in `song-stats.json` as of 1 January 2026, from its git history */
const SONGS_AT_YEAR_START = 5368;

// Not to count next year's songs once January comes
const addedAfterYearEnd = Object.entries(songStats.additionsPerYear)
  .filter(([year]) => Number(year) > WRAPPED_YEAR)
  .reduce((total, [, count]) => total + count, 0);

export interface CatalogueFacts {
  /** In the game at the end of the year */
  songs: number;
  /** During the year */
  added: number;
}

const songsAtYearEnd = songStats.songs - addedAfterYearEnd;

export const catalogueFacts: CatalogueFacts = {
  songs: songsAtYearEnd,
  added: songsAtYearEnd - SONGS_AT_YEAR_START,
};

/** The year the player runs out of songs, at as many different ones a year as they sang in this one */
export const getFinishYear = (
  songsInGame: number,
  { uniqueSongs, uniqueSongsInGame }: Pick<WrappedStats, 'uniqueSongs' | 'uniqueSongsInGame'>,
) => WRAPPED_YEAR + Math.ceil(Math.max(0, songsInGame - uniqueSongsInGame) / uniqueSongs);
