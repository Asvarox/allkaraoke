import posthog from 'posthog-js';
import { ReactNode, useMemo } from 'react';

import { SongPreview } from '~/interfaces';
import useSongIndex from '~/modules/songs/hooks/use-song-index';
import useRecommendedSongs from '~/routes/sing-a-song/song-selection/hooks/use-recommended-songs';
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
}

const groupSongsByLetter = (song: SongPreview): Pick<SongGroup, 'name'> => {
  const nonAlphaRegex = /[^a-zA-Z]/;

  return {
    name: isFinite(+song.artist[0]) || nonAlphaRegex.test(song.artist[0]) ? '0-9' : song.artist[0].toUpperCase(),
  };
};

/**
 * @param additionalSong - If provided, the song will be added to the song list and preselected. So e.g. when list contains only polish songs and user remotely selects english song, it will be added to the list and actually selected
 */
export default function useSongList(additionalSong: string | null) {
  const songList = useSongIndex();
  const {
    value: { popular },
    loading,
  } = useRecommendedSongs(songList.data);

  const isLoading = songList.isLoading || loading;

  const { filters, filteredList, setFilters, selectedPlaylist, setSelectedPlaylist, playlists, playlist } =
    useSongListFilter(songList.data, popular, isLoading, additionalSong);

  const existingSongIds = useMemo(() => new Set(songList.data.map((song) => song.id)), [songList.data]);
  const { unverifiedSongs, isLoading: unverifiedSongsLoading } = useUnverifiedSongsSearch({
    searchText: filters.search ?? '',
    regularResultsCount: filteredList.length,
    fallbackThreshold: 8,
    existingSongIds,
  });

  const mergedSearchList = useMemo(
    () => (filters.search ? [...filteredList, ...unverifiedSongs] : filteredList),
    [filters.search, filteredList, unverifiedSongs],
  );

  const groupedSongList = useMemo(() => {
    const groups: SongGroup[] = [];
    const popularIds = new Set(popular);

    if (filters.search) {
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
      const sortedList = playlist?.sortingFn ? [...filteredList].sort(playlist.sortingFn) : filteredList;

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
  }, [filteredList, filters.search, popular, playlist, unverifiedSongs]);

  return {
    groupedSongList,
    songList: mergedSearchList,
    unverifiedSongsLoading: filteredList.length === 0 && unverifiedSongsLoading,
    filters,
    setFilters,
    isLoading,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
  };
}
