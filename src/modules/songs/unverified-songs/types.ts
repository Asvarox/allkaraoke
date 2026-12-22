export type SongSourceType = 'library' | 'unverified';

export interface UnverifiedSongSearchResult {
  sharedSongId: string;
  songId: string;
  artist: string;
  title: string;
  language: string[];
  videoId: string;
}

export interface UnverifiedSongPayload extends UnverifiedSongSearchResult {
  songTxt: string;
}

export interface UnverifiedSongRatingPayload {
  feedbackType: 'ok' | 'bad';
  issues: string[];
  completionPercentage: number;
}

/** When a song's first and last notes start in its video, and its tempo: what syncing a song can change */
export interface SongTiming {
  bpm: number;
  firstNoteMs: number;
  lastNoteMs: number;
}

/** What the auto-align job (allkaraoke-songs) made of a shared song's timing. Dropped once an admin saves the song. */
export interface SongAutoAlignment {
  /** The script's version, to compare how versions do */
  version: string;
  verdict: 'in sync' | 'shift' | 'bpm' | 'sections' | 'not one line' | 'unclear';
  checkedAt: number;
  submitted: SongTiming;
  /** Missing when the song was left as submitted */
  aligned?: SongTiming;
}
