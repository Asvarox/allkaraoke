/**
 * Reads the songs shared by players. The admin panel and the jobs of the allkaraoke-songs repo write them, so keep the
 * keys and shapes the same as in its worker/admin/unverified-songs-store.ts.
 */

export interface UnverifiedSongRecord {
  sharedSongId: string;
  externalSongId?: string;
  songId: string;
  songTxt: string;
  artist: string;
  title: string;
  language: string[];
  videoId: string;
  validatedAt: number;
  firstSeenAt: number;
  updated: number;
  lastSeenAt: number;
  sourceUserId: string;
  sourceEventAt: number;
  /** When an admin saved the song: its timing is theirs, so it is never auto-aligned again */
  reviewedAt?: number;
}

export type UnverifiedSongIndexEntry = Pick<
  UnverifiedSongRecord,
  | 'sharedSongId'
  | 'externalSongId'
  | 'songId'
  | 'artist'
  | 'title'
  | 'language'
  | 'videoId'
  | 'firstSeenAt'
  | 'updated'
  | 'reviewedAt'
>;

type LegacyUnverifiedSongRecord = Omit<UnverifiedSongRecord, 'sharedSongId' | 'validatedAt'> & {
  sharedSongId?: string;
  externalSongId?: string;
  validatedAt?: number;
  verifiedAt?: number;
};

type LegacyUnverifiedSongIndexEntry = Omit<UnverifiedSongIndexEntry, 'sharedSongId'> & {
  sharedSongId?: string;
  externalSongId?: string;
};

interface StoredAlignment {
  /** The `updated` of the record it was made from */
  updated: number;
  /** Missing when the song was left as submitted */
  songTxt?: string;
}

const LEGACY_SHARED_SONG_KEY_PREFIX = 'shared-song:';
const LEGACY_SHARED_SONGS_INDEX_KEY = 'shared-songs-index';

/**
 * Alignments are stored apart from the songs, so the auto-align job never writes a record an admin may be saving:
 * KV has no transactions, and its reads can be a minute old. Each names the `updated` of the record it was made from,
 * and readers ignore it once the record has moved on, however late it was written.
 */
const ALIGNMENT_KEY_PREFIX = 'unverified-song-alignment:';

const getAlignmentKey = (sharedSongId: string) => `${ALIGNMENT_KEY_PREFIX}${sharedSongId}`;

const getStorageKey = (sharedSongId: string) => `${LEGACY_SHARED_SONG_KEY_PREFIX}${sharedSongId}`;

const getLegacySharedSongId = (record: { sharedSongId?: string; externalSongId?: string }) =>
  record.sharedSongId ?? record.externalSongId;

const normalizeRecord = (record: LegacyUnverifiedSongRecord | null): UnverifiedSongRecord | null => {
  if (!record) return null;

  const sharedSongId = getLegacySharedSongId(record);
  const validatedAt = record.validatedAt ?? record.verifiedAt;
  if (!sharedSongId || typeof validatedAt !== 'number') return null;

  return {
    ...record,
    sharedSongId,
    externalSongId: sharedSongId,
    validatedAt,
  };
};

const normalizeIndexEntry = (entry: LegacyUnverifiedSongIndexEntry | null): UnverifiedSongIndexEntry | null => {
  if (!entry) return null;

  const sharedSongId = getLegacySharedSongId(entry);
  if (!sharedSongId) return null;

  return {
    ...entry,
    sharedSongId,
    externalSongId: sharedSongId,
  };
};

const getUpdated = ({ updated, firstSeenAt }: Pick<UnverifiedSongRecord, 'updated' | 'firstSeenAt'>) =>
  updated ?? firstSeenAt;

const getIndex = async (kvNamespace: KVNamespace): Promise<UnverifiedSongIndexEntry[]> =>
  ((await kvNamespace.get<LegacyUnverifiedSongIndexEntry[]>(LEGACY_SHARED_SONGS_INDEX_KEY, 'json')) ?? []).flatMap(
    (entry) => {
      const normalizedEntry = normalizeIndexEntry(entry);
      return normalizedEntry ? [normalizedEntry] : [];
    },
  );

export const listUnverifiedSongs = async (kvNamespace: KVNamespace) => {
  const index = await getIndex(kvNamespace);

  return index;
};

const isAlignmentOf = (
  alignment: StoredAlignment,
  song: Pick<UnverifiedSongRecord, 'updated' | 'firstSeenAt' | 'reviewedAt'>,
) => !song.reviewedAt && alignment.updated === getUpdated(song);

const getStoredRecord = async (kvNamespace: KVNamespace, sharedSongId: string) =>
  normalizeRecord(await kvNamespace.get<LegacyUnverifiedSongRecord>(getStorageKey(sharedSongId), 'json'));

const getAlignment = (kvNamespace: KVNamespace, sharedSongId: string) =>
  kvNamespace.get<StoredAlignment>(getAlignmentKey(sharedSongId), 'json');

/** The song as it should be sung and edited: with its auto-aligned txt, if it has one */
export const getUnverifiedSong = async (
  kvNamespace: KVNamespace,
  sharedSongId: string,
): Promise<UnverifiedSongRecord | null> => {
  const [record, alignment] = await Promise.all([
    getStoredRecord(kvNamespace, sharedSongId),
    getAlignment(kvNamespace, sharedSongId),
  ]);
  if (!record || !alignment || !isAlignmentOf(alignment, record)) return record;

  return { ...record, songTxt: alignment.songTxt ?? record.songTxt };
};
