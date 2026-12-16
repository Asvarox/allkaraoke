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

/** An admin's decision about the catalogue, applied by the song import. The latest one per song wins. */
export type CatalogChange =
  | { songId: string; action: 'upsert'; songTxt: string; updatedAt: number }
  | { songId: string; action: 'remove'; updatedAt: number };

export interface SongSharingList<T> {
  items: T[];
  /** Pass as `cursor` for the next page, null when this was the last one */
  cursor: string | null;
}
