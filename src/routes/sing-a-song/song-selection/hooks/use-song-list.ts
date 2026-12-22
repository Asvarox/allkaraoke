import posthog from 'posthog-js';
import { ReactNode, useMemo, useState } from 'react';

import { SongPreview } from '~/interfaces';
import {
  ArtistSection,
  artistKey,
  cleanArtistName,
  splitIntoArtistSections,
} from '~/routes/sing-a-song/song-selection/hooks/artist-sections';
import useArtistSectionsEnabled from '~/routes/sing-a-song/song-selection/hooks/use-artist-sections-enabled';
import { useSongListFilter } from '~/routes/sing-a-song/song-selection/hooks/use-song-list-filter';
import useUnverifiedSongsSearch from '~/routes/sing-a-song/song-selection/hooks/use-unverified-songs-search';

export interface SongGroup {
  name: string;
  displayShort?: ReactNode;
  displayLong?: ReactNode;
  /**
   * Plain-text label for the remote mic's mirrored group row. `displayShort` can't be sent (it's
   * JSX — e.g. a country flag), so a group whose `name` isn't presentable on its own supplies one.
   */
  remoteLabel?: string;
  songs: Array<{ index: number; song: SongPreview; isPopular: boolean }>;
  isNew?: boolean;
  /**
   * Set on the parts the list splits a letter group into around artist sections. `letter` carries the
   * letter's header, `plain` has no header, `artist` has the artist's header. Unset: a whole group.
   */
  segment?: 'letter' | 'plain' | 'artist';
  artistSection?: ArtistSection;
  /** A line above the segment, where songs that aren't in an artist section follow one */
  separatorBefore?: boolean;
  /** Id of the tile after the songs that expands or collapses the artist section */
  moreTileId?: string;
  /** On a letter group merged back from its segments: ids of all their tiles */
  moreTileIds?: string[];
}

/** Accents and leading punctuation are skipped: Łona sits under L, “Weird Al” Yankovic under W */
export const groupSongsByLetter = (song: Pick<SongPreview, 'artist'>): Pick<SongGroup, 'name'> => {
  const [first] = artistKey(song.artist);

  return { name: /[a-z]/.test(first) ? first.toUpperCase() : '0-9' };
};

const sortNames = new Map<string, string>();
/** The name as `groupSongsByLetter` reads it, with the spaces kept so whole words are compared (The Who, Theory) */
const getSortName = (artist: string) => {
  let name = sortNames.get(artist);
  if (name === undefined) {
    name = cleanArtistName(artist) || artist;
    sortNames.set(artist, name);
  }
  return name;
};

/** Spellings of one artist (T. Love, T.Love) stay together, and an artist's songs keep their order */
export const sortByArtist = <T extends Pick<SongPreview, 'artist'>>(songs: T[]): T[] => {
  const nameByKey = new Map<string, string>();
  songs.forEach(({ artist }) => {
    const key = artistKey(artist);
    const name = getSortName(artist);
    const current = nameByKey.get(key);
    if (current === undefined || name < current) nameByKey.set(key, name);
  });
  const nameOf = (song: T) => nameByKey.get(artistKey(song.artist))!;

  return [...songs].sort((a, b) => (nameOf(a) < nameOf(b) ? -1 : nameOf(a) > nameOf(b) ? 1 : 0));
};

/**
 * @param songs - The loaded song index, see useSongSelectionData
 * @param popular - Ids of the recommended songs, see useSongSelectionData
 * @param additionalSong - If provided, the song will be added to the song list and preselected. So e.g. when list contains only polish songs and user remotely selects english song, it will be added to the list and actually selected
 */
export default function useSongList(songs: SongPreview[], popular: string[], additionalSong: string | null) {
  const artistSectionsEnabled = useArtistSectionsEnabled();
  const {
    filters,
    deferredFilters,
    filteredList,
    setFilters,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
    playlist,
    extrasLibrary,
    temporarySongId,
  } = useSongListFilter(songs, popular, additionalSong, artistSectionsEnabled);
  const [expandedSections, setExpandedSections] = useState(() => ({
    playlist: selectedPlaylist,
    keys: new Set<string>(),
  }));
  if (expandedSections.playlist !== selectedPlaylist) {
    setExpandedSections({ playlist: selectedPlaylist, keys: new Set() });
  }
  const expandArtistSection = (key: string) =>
    setExpandedSections((current) => ({ ...current, keys: new Set(current.keys).add(key) }));

  const existingSongIds = useMemo(() => new Set(songs.map((song) => song.id)), [songs]);
  const { unverifiedSongs, isLoading: unverifiedSongsLoading } = useUnverifiedSongsSearch({
    searchText: filters.search ?? '',
    regularResultsCount: filteredList.length,
    fallbackThreshold: 8,
    existingSongIds,
  });

  const mergedSearchList = useMemo(
    () => (deferredFilters.search ? [...filteredList, ...unverifiedSongs] : filteredList),
    [deferredFilters.search, filteredList, unverifiedSongs],
  );

  const groupedSongList = useMemo(() => {
    const groups: SongGroup[] = [];
    const popularIds = new Set(popular);

    // The deferred search, so the rows are grouped by the same search they were filtered with
    if (deferredFilters.search) {
      groups.push({
        name: 'Search results',
        songs: filteredList.map((song, index) => ({ index, song, isPopular: popularIds.has(song.id) })),
      });

      if (unverifiedSongs.length > 0) {
        groups.push({
          name: 'Unverified songs',
          songs: unverifiedSongs.map((song, index) => ({
            index: filteredList.length + index,
            song,
            isPopular: false,
          })),
        });
      }

      return groups;
    } else {
      if (filteredList.length === 0) return [];
      const isGroupedByLetter = !playlist?.groupData && !playlist?.sortingFn;
      const sortedList = playlist?.sortingFn
        ? [...filteredList].sort(playlist.sortingFn)
        : isGroupedByLetter
          ? sortByArtist(filteredList)
          : filteredList;

      // Precompute a map from song id to its index in filteredList to avoid O(n²) indexOf calls
      const songIndexMap = new Map(filteredList.map((song, index) => [song.id, index]));

      const groupData = playlist?.groupData ?? groupSongsByLetter;
      sortedList.forEach((song) => {
        let groupInfo: ReturnType<typeof groupData>;
        try {
          groupInfo = groupData(song);
        } catch (e) {
          console.error(e);
          posthog.captureException(e);
          return;
        }
        const { name, ...rest } = groupInfo;
        let group = groups.find((group) => group.name === name);
        if (!group) {
          group = { name, songs: [], ...rest };
          groups.push(group);
        }

        group.songs.push({ index: songIndexMap.get(song.id) ?? 0, song, isPopular: popularIds.has(song.id) });
      });

      // Names with no Latin spelling sort last, but belong to 0-9
      if (isGroupedByLetter) groups.sort((a, b) => (a.name < b.name ? -1 : 1));

      const finalGroups = playlist?.postGrouping?.(groups) ?? groups;

      if (!playlist?.hideNew) {
        const newSongs = filteredList.filter((song) => song.isNew);

        if (newSongs.length && newSongs.length < 50) {
          finalGroups.unshift({
            name: 'New',
            isNew: true,
            songs: newSongs.map((song) => ({
              song,
              index: songIndexMap.get(song.id) ?? 0,
              isPopular: popularIds.has(song.id),
            })),
          });
        }
      }

      return finalGroups;
    }
  }, [filteredList, deferredFilters.search, popular, playlist, unverifiedSongs]);

  // Only the playlists grouped by letter, where an artist's songs sit next to each other
  const { segments: songSegments, extraSongs } = useMemo(
    () =>
      !artistSectionsEnabled || deferredFilters.search || playlist?.groupData
        ? { segments: groupedSongList, extraSongs: [] }
        : splitIntoArtistSections(groupedSongList, extrasLibrary, expandedSections.keys, mergedSearchList.length, {
            catalog: songs,
            popularIds: new Set(popular),
            temporarySongId,
          }),
    [
      artistSectionsEnabled,
      groupedSongList,
      deferredFilters.search,
      playlist,
      extrasLibrary,
      expandedSections.keys,
      mergedSearchList.length,
      songs,
      popular,
      temporarySongId,
    ],
  );
  const songList = useMemo(
    () => (extraSongs.length ? [...mergedSearchList, ...extraSongs] : mergedSearchList),
    [mergedSearchList, extraSongs],
  );

  return {
    groupedSongList,
    songSegments,
    expandArtistSection,
    songList,
    unverifiedSongsLoading: filteredList.length === 0 && unverifiedSongsLoading,
    filters,
    deferredFilters,
    setFilters,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
  };
}
