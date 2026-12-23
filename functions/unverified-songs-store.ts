import type { SongAutoAlignment } from '../src/modules/songs/unverified-songs/types';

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

interface WithAutoAlign {
  autoAlign?: SongAutoAlignment;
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

const toIndexEntry = (record: UnverifiedSongRecord): UnverifiedSongIndexEntry => ({
  sharedSongId: record.sharedSongId,
  externalSongId: record.sharedSongId,
  songId: record.songId,
  artist: record.artist,
  title: record.title,
  language: record.language,
  videoId: record.videoId,
  firstSeenAt: record.firstSeenAt,
  updated: getUpdated(record),
  reviewedAt: record.reviewedAt,
});

const getIndex = async (kvNamespace: KVNamespace): Promise<UnverifiedSongIndexEntry[]> =>
  ((await kvNamespace.get<LegacyUnverifiedSongIndexEntry[]>(LEGACY_SHARED_SONGS_INDEX_KEY, 'json')) ?? []).flatMap(
    (entry) => {
      const normalizedEntry = normalizeIndexEntry(entry);
      return normalizedEntry ? [normalizedEntry] : [];
    },
  );

const addToIndex = async (kvNamespace: KVNamespace, entry: UnverifiedSongIndexEntry) => {
  const index = await getIndex(kvNamespace);
  const nextIndex = [...index.filter((song) => song.sharedSongId !== entry.sharedSongId), entry];
  await kvNamespace.put(LEGACY_SHARED_SONGS_INDEX_KEY, JSON.stringify(nextIndex));
};

const removeFromIndex = async (kvNamespace: KVNamespace, sharedSongId: string) => {
  const index = await getIndex(kvNamespace);
  await kvNamespace.put(
    LEGACY_SHARED_SONGS_INDEX_KEY,
    JSON.stringify(index.filter((song) => song.sharedSongId !== sharedSongId)),
  );
};

type StoredAlignment = Omit<UnverifiedSongAlignment, 'sharedSongId'>;
/** Kept as the key's metadata too, which a list returns without reading every alignment */
type AlignmentSummary = Omit<StoredAlignment, 'songTxt'>;

const listAlignments = async (kvNamespace: KVNamespace) => {
  const alignments = new Map<string, AlignmentSummary>();
  let cursor: string | undefined;

  do {
    const page = await kvNamespace.list<AlignmentSummary>({ prefix: ALIGNMENT_KEY_PREFIX, cursor });
    page.keys.forEach(({ name, metadata }) => {
      if (metadata) alignments.set(name.slice(ALIGNMENT_KEY_PREFIX.length), metadata);
    });
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return alignments;
};

export const listUnverifiedSongs = async (kvNamespace: KVNamespace) => {
  const index = await getIndex(kvNamespace);

  return index;
};

const isAlignmentOf = (
  alignment: Pick<UnverifiedSongAlignment, 'updated'>,
  song: Pick<UnverifiedSongRecord, 'updated' | 'firstSeenAt' | 'reviewedAt'>,
) => !song.reviewedAt && alignment.updated === getUpdated(song);

/** The index with each song's alignment, for the admin panel and the auto-align job */
export const listUnverifiedSongsWithAlignments = async (
  kvNamespace: KVNamespace,
): Promise<(UnverifiedSongIndexEntry & WithAutoAlign)[]> => {
  const [index, alignments] = await Promise.all([getIndex(kvNamespace), listAlignments(kvNamespace)]);

  return index.map((song) => {
    const alignment = alignments.get(song.sharedSongId);
    return alignment && isAlignmentOf(alignment, song) ? { ...song, autoAlign: alignment.autoAlign } : song;
  });
};

const getStoredRecord = async (kvNamespace: KVNamespace, sharedSongId: string) =>
  normalizeRecord(await kvNamespace.get<LegacyUnverifiedSongRecord>(getStorageKey(sharedSongId), 'json'));

const getAlignment = (kvNamespace: KVNamespace, sharedSongId: string) =>
  kvNamespace.get<StoredAlignment>(getAlignmentKey(sharedSongId), 'json');

/** The song as it should be sung and edited: with its auto-aligned txt, if it has one */
export const getUnverifiedSong = async (
  kvNamespace: KVNamespace,
  sharedSongId: string,
): Promise<(UnverifiedSongRecord & WithAutoAlign) | null> => {
  const [record, alignment] = await Promise.all([
    getStoredRecord(kvNamespace, sharedSongId),
    getAlignment(kvNamespace, sharedSongId),
  ]);
  if (!record || !alignment || !isAlignmentOf(alignment, record)) return record;

  return { ...record, songTxt: alignment.songTxt ?? record.songTxt, autoAlign: alignment.autoAlign };
};

export const upsertUnverifiedSong = async (kvNamespace: KVNamespace, record: UnverifiedSongRecord) => {
  const storageKey = getStorageKey(record.sharedSongId);
  const storageRecord: UnverifiedSongRecord = {
    ...record,
    externalSongId: record.sharedSongId,
    validatedAt: record.validatedAt,
  };
  await kvNamespace.put(storageKey, JSON.stringify(storageRecord));
  await addToIndex(kvNamespace, toIndexEntry(record));
  // It was made for the replaced submission
  await kvNamespace.delete(getAlignmentKey(record.sharedSongId));
};

/** Returns the removed song, or null when there was none */
export const removeUnverifiedSong = async (kvNamespace: KVNamespace, sharedSongId: string) => {
  const currentSong = await getUnverifiedSong(kvNamespace, sharedSongId);

  // The record goes first: if that fails, the song that stays still has its alignment
  if (currentSong) await kvNamespace.delete(getStorageKey(sharedSongId));
  await kvNamespace.delete(getAlignmentKey(sharedSongId));
  await removeFromIndex(kvNamespace, sharedSongId);

  return currentSong;
};

export type UnverifiedSongUpdate = Pick<
  UnverifiedSongRecord,
  'songId' | 'songTxt' | 'artist' | 'title' | 'language' | 'videoId'
>;

/** An admin's edit. Returns the record it replaced, or null when there is none. */
export const updateUnverifiedSong = async (
  kvNamespace: KVNamespace,
  sharedSongId: string,
  update: UnverifiedSongUpdate,
): Promise<(UnverifiedSongRecord & WithAutoAlign) | null> => {
  const currentSong = await getUnverifiedSong(kvNamespace, sharedSongId);

  if (!currentSong) {
    return null;
  }

  const { autoAlign: _replacedAlignment, ...currentRecord } = currentSong;

  const now = Date.now();
  const updatedRecord: UnverifiedSongRecord = {
    ...currentRecord,
    ...update,
    sharedSongId,
    externalSongId: sharedSongId,
    updated: now,
    lastSeenAt: now,
    reviewedAt: now,
  };

  await kvNamespace.put(getStorageKey(sharedSongId), JSON.stringify(updatedRecord));
  await addToIndex(kvNamespace, toIndexEntry(updatedRecord));
  await kvNamespace.delete(getAlignmentKey(sharedSongId));

  return currentSong;
};

export interface UnverifiedSongAlignment {
  sharedSongId: string;
  /** The record's `updated` the job read, so it never overwrites an edit made since */
  updated: number;
  /** Missing when the song was left as submitted */
  songTxt?: string;
  autoAlign: SongAutoAlignment;
}

export const alignUnverifiedSong = async (
  kvNamespace: KVNamespace,
  { sharedSongId, updated, songTxt, autoAlign }: UnverifiedSongAlignment,
): Promise<'aligned' | 'not-found' | 'changed'> => {
  const [record, currentAlignment] = await Promise.all([
    getStoredRecord(kvNamespace, sharedSongId),
    getAlignment(kvNamespace, sharedSongId),
  ]);

  if (!record) return 'not-found';

  if (!isAlignmentOf({ updated }, record)) {
    // The index missed the last save, and would offer the song to the job on every run
    if (getUpdated(record) > updated) await addToIndex(kvNamespace, toIndexEntry(record));
    return 'changed';
  }

  // Already moved, so what the job read as submitted was its own timing
  if (currentAlignment?.songTxt && isAlignmentOf(currentAlignment, record)) return 'changed';

  const alignment: StoredAlignment = { updated, songTxt, autoAlign };
  const metadata: AlignmentSummary = { updated, autoAlign };
  await kvNamespace.put(getAlignmentKey(sharedSongId), JSON.stringify(alignment), { metadata });

  return 'aligned';
};

export const regenerateIndex = async (kvNamespace: KVNamespace) => {
  const listResponse = await kvNamespace.list({ prefix: LEGACY_SHARED_SONG_KEY_PREFIX });
  const records = await Promise.all(
    listResponse.keys.map(async ({ name }) => {
      return normalizeRecord(await kvNamespace.get<LegacyUnverifiedSongRecord>(name, 'json'));
    }),
  );

  const indexEntries: UnverifiedSongIndexEntry[] = records
    .filter((record): record is UnverifiedSongRecord => record !== null)
    .map(toIndexEntry);

  await kvNamespace.put(LEGACY_SHARED_SONGS_INDEX_KEY, JSON.stringify(indexEntries));
};
