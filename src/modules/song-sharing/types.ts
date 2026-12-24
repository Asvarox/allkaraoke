export const SONG_SHARING_PATHS = {
  share: '/song-sharing/share',
  unshare: '/song-sharing/unshare',
} as const;

// Player writes

export interface SongShareInput {
  clientId: string;
  songId: string;
  songTxt: string;
  isBuiltIn: boolean;
}

export interface SongUnshareInput {
  clientId: string;
  songId: string;
}

// Stored in KV (SHARED_SONGS_KV)

/** A player's shared song, waiting for the promotion job. Overwritten by a newer share of the same song id. */
export interface SongSubmission {
  songId: string;
  songTxt: string;
  isBuiltIn: boolean;
  clientId: string;
  submittedAt: number;
}
