import { SongPreview } from '~/interfaces';
import { removeAccents } from '~/modules/utils/clear-string';
import type { SongGroup } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';

/** An artist with more songs than this in the playlist gets a section */
export const ARTIST_FLOOD_THRESHOLD = 8;
/** An artist with at least this many songs in the playlist, and more in the library, gets a section */
export const ARTIST_DISCOVERY_MIN = 2;

const MORE_TILE_PREFIX = 'artist-more:';

export const isMoreTileId = (id: string) => id.startsWith(MORE_TILE_PREFIX);

/** Lowercase, without accents and punctuation. Letters transliteration can't spell in Latin (太郎) stay */
export const cleanArtistName = (artist: string) =>
  removeAccents(artist)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, '')
    .trim();

const artistKeys = new Map<string, string>();
/** Spellings that differ only in case, accents or punctuation (Podsiadło, Podsiadlo) count as one artist */
export const artistKey = (artist: string) => {
  let key = artistKeys.get(artist);
  if (key === undefined) {
    // Names of only punctuation would all clean to '', so they stay as written
    key = cleanArtistName(artist).replaceAll(' ', '') || artist.trim().toLowerCase();
    artistKeys.set(artist, key);
  }
  return key;
};

export interface ArtistSection {
  artist: string;
  /** Identifies the section across renders, also the key of its expanded state */
  key: string;
  /** All the artist's songs in the game, also those the playlist's own rules leave out */
  catalogCount: number;
  /** Library songs the section hides until it's expanded */
  hiddenCount: number;
  /** Up to 14 songs to show on the "more" tile */
  previewSongs: SongPreview[];
  /** The song focus moves to once the section expands */
  firstRevealedSongId: string | null;
}

interface SplitOptions {
  /** Every song in the game, to count an artist's songs in */
  catalog?: SongPreview[];
  popularIds?: ReadonlySet<string>;
  /** A song in the list only while it's focused: sections are built as if it was already gone */
  temporarySongId?: string | null;
}

/**
 * Splits the list into rows-friendly segments. Each segment keeps its letter group's `name`,
 * so the letter navigation still sees one group per letter.
 */
export function splitIntoArtistSections(
  groups: SongGroup[],
  library: SongPreview[],
  expandedKeys: ReadonlySet<string>,
  firstExtraIndex: number,
  { catalog = library, popularIds, temporarySongId }: SplitOptions = {},
): { segments: SongGroup[]; extraSongs: SongPreview[] } {
  const libraryByArtist = new Map<string, SongPreview[]>();
  library.forEach((song) => {
    const songs = libraryByArtist.get(artistKey(song.artist)) ?? [];
    songs.push(song);
    libraryByArtist.set(artistKey(song.artist), songs);
  });
  const catalogCounts = new Map<string, number>();
  catalog.forEach(({ artist }) =>
    catalogCounts.set(artistKey(artist), (catalogCounts.get(artistKey(artist)) ?? 0) + 1),
  );

  const segments: SongGroup[] = [];
  const extraSongs: SongPreview[] = [];
  let nextIndex = firstExtraIndex;

  groups.forEach((group) => {
    if (group.isNew) {
      segments.push(group);
      return;
    }

    const byArtist = new Map<string, SongGroup['songs']>();
    group.songs.forEach((item) => {
      const items = byArtist.get(artistKey(item.song.artist)) ?? [];
      items.push(item);
      byArtist.set(artistKey(item.song.artist), items);
    });

    const isPermanent = (id: string) => id !== temporarySongId;
    const playlistIds = new Set(group.songs.map((item) => item.song.id).filter(isPermanent));
    const libraryExtras = (artist: string) =>
      (libraryByArtist.get(artist) ?? []).filter((song) => !playlistIds.has(song.id));

    const qualifies = (artist: string, items: SongGroup['songs']) => {
      const count = items.filter((item) => isPermanent(item.song.id)).length;
      return count > ARTIST_FLOOD_THRESHOLD || (count >= ARTIST_DISCOVERY_MIN && libraryExtras(artist).length > 0);
    };

    if (![...byArtist].some(([artist, items]) => qualifies(artist, items))) {
      segments.push(group);
      return;
    }

    let plainRun: SongGroup['songs'] = [];
    let isFirst = true;
    // A separator goes under an artist section when songs without one follow it
    let previousIsArtist = false;
    const pushSegment = (segment: Pick<SongGroup, 'songs' | 'segment' | 'moreTileId' | 'artistSection'>) => {
      const separatorBefore = previousIsArtist && segment.segment === 'plain';
      segments.push({ ...group, ...segment, segment: isFirst ? 'letter' : segment.segment, separatorBefore });
      isFirst = false;
      previousIsArtist = segment.segment === 'artist';
    };
    const flushPlain = () => {
      if (plainRun.length) pushSegment({ songs: plainRun, segment: 'plain' });
      plainRun = [];
    };

    byArtist.forEach((items, artist) => {
      if (!qualifies(artist, items)) {
        plainRun.push(...items);
        return;
      }
      flushPlain();
      // The letter's header can't share a segment with the artist's own header
      if (isFirst) pushSegment({ songs: [], segment: 'letter' });

      const key = `${group.name}:${artist}`;
      const allExtras = libraryExtras(artist);
      // The temporary song counts as an extra, but it's on the list already
      const extras = allExtras.filter((song) => isPermanent(song.id));
      // A tile for a single song would take its place anyway, so the song shows straight away
      const showExtras = allExtras.length === 1 || expandedKeys.has(key);
      // Only shown extras join the song list, so only they take an index
      const extraItems = showExtras
        ? extras.map((song) => ({ index: nextIndex++, song, isPopular: !!popularIds?.has(song.id) }))
        : [];
      if (showExtras) extraSongs.push(...extras);

      pushSegment({
        segment: 'artist',
        songs: showExtras ? [...items, ...extraItems] : items,
        moreTileId: showExtras || !extras.length ? undefined : `${MORE_TILE_PREFIX}${key}`,
        artistSection: {
          artist: items[0].song.artist,
          key,
          catalogCount: catalogCounts.get(artist) ?? 0,
          hiddenCount: showExtras ? 0 : extras.length,
          previewSongs: showExtras ? [] : extras.slice(0, 14),
          firstRevealedSongId: extras[0]?.id ?? null,
        },
      });
    });
    flushPlain();
  });

  return { segments, extraSongs };
}

/** One group per letter again, revealed songs included: what the letter buttons and the phone mirror show */
export function mergeSegments(segments: SongGroup[]): SongGroup[] {
  const merged: SongGroup[] = [];
  segments.forEach((segment) => {
    const last = merged.at(-1);
    const moreTileIds = segment.moreTileId ? [segment.moreTileId] : [];
    if (segment.segment && segment.segment !== 'letter' && last) {
      last.songs = [...last.songs, ...segment.songs];
      last.moreTileIds = [...(last.moreTileIds ?? []), ...moreTileIds];
      return;
    }
    const reset = { segment: undefined, artistSection: undefined, separatorBefore: undefined, moreTileId: undefined };
    merged.push({ ...segment, ...reset, songs: [...segment.songs], moreTileIds });
  });
  return merged;
}
