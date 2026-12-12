import christmasSongIds from 'virtual:christmas-song-ids';

// Relative import on purpose: the `~` alias is only configured for the app build
import { LEADERBOARD_EVENTS, LeaderboardEvent } from '../src/modules/leaderboard/consts';

/** The songs each event board ranks, generated at build time from the song index. */
const EVENT_SONG_IDS: Record<LeaderboardEvent, string[]> = {
  christmas: christmasSongIds,
};

export const leaderboardEvents = (Object.keys(LEADERBOARD_EVENTS) as LeaderboardEvent[]).map((event) => ({
  event,
  start: LEADERBOARD_EVENTS[event].start,
  songIds: EVENT_SONG_IDS[event],
  songIdSet: new Set(EVENT_SONG_IDS[event]),
}));
