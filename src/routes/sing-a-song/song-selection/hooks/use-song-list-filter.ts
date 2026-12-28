import uFuzzy from '@leeoniya/ufuzzy';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';

import { SongPreview } from '~/interfaces';
import hasTag from '~/modules/songs/utils/has-tag';
import isSongRecentlyUpdated from '~/modules/songs/utils/is-song-recently-updated';
import clearString, { removeAccents } from '~/modules/utils/clear-string';
import { ExcludedLanguagesSetting, useSettingValue } from '~/routes/settings/settings-state';
import { setPlaylistInstrumentalDefault } from '~/routes/sing-a-song/song-selection/components/song-settings/use-play-instrumental';
import { replaceSearchParam } from '~/routes/sing-a-song/song-selection/hooks/extended-preview-url';
import { LANGUAGE_PLAYLIST_PREFIX, usePlaylists } from '~/routes/sing-a-song/song-selection/hooks/use-playlists';

type FilterFunc = (
  songList: SongPreview[],
  value: any,
  appliedFilters: AppliedFilters,
  list: SongPreview[],
) => SongPreview[];

export interface AppliedFilters {
  yearBefore?: number;
  yearAfter?: number;
  language?: string;
  excludeLanguages?: string[];
  skipExcludedLanguages?: boolean;
  search?: string;
  edition?: string;
  tag?: string;
  recentlyUpdated?: boolean | null;
  duet?: boolean | null;
  instrumental?: boolean;
  specificSongs?: string[];
  additionalSongs?: string[];
}

const isSearchApplied = (appliedFilters: AppliedFilters) => clearString(appliedFilters?.search ?? '').length > 2;

const emptyFilters: AppliedFilters = {};
const noSongs: SongPreview[] = [];

const ALPHANUMERIC__SPACE_REGEX = /[^0-9a-z ]/gi;

const getSearchString = (str: string) => removeAccents(str).toLowerCase().replace(ALPHANUMERIC__SPACE_REGEX, '');

// Transliterating every song on each key press is the bulk of a search, so each song's haystack is kept
const haystackCache = new WeakMap<object, string>();
const getHaystack = (song: Pick<SongPreview, 'artist' | 'title'>) => {
  let haystack = haystackCache.get(song);
  if (haystack === undefined) {
    haystack = `${getSearchString(song.artist)} ${getSearchString(song.title)}`;
    haystackCache.set(song, haystack);
  }
  return haystack;
};

/** Fills the haystack cache in idle time, so the first key press of a search doesn't transliterate the whole catalog */
function warmHaystacks(list: SongPreview[]) {
  if (typeof requestIdleCallback === 'undefined') return () => undefined;
  let index = 0;
  let handle = requestIdleCallback(function work(deadline) {
    while (index < list.length && deadline.timeRemaining() > 1) getHaystack(list[index++]);
    if (index < list.length) handle = requestIdleCallback(work);
  });
  return () => cancelIdleCallback(handle);
}

const fuzz = new uFuzzy({});

export function searchList<T extends Pick<SongPreview, 'artist' | 'title' | 'search'>>(list: T[], search: string): T[] {
  const cleanSearch = clearString(search);

  if (cleanSearch.length > 0) {
    const [, info, order] = fuzz.search(list.map(getHaystack), getSearchString(search));
    if (order && info) {
      return order.map((item) => list[info.idx[item]]);
    } else {
      return list.filter((song) => song.search.includes(cleanSearch));
    }
  }

  return list;
}

export const filteringFunctions: Record<keyof AppliedFilters, FilterFunc> = {
  language: (songList, language: string) => {
    if (language === '') return songList;

    return songList.filter((song) => {
      return song.language.includes(language);
    });
  },
  excludeLanguages: (songList, languages: string[] = [], appliedFilters = {}) => {
    if (languages.length === 0 || isSearchApplied(appliedFilters) || appliedFilters.skipExcludedLanguages)
      return songList;

    return songList.filter((song) => {
      return !song.language.every((songLang) => languages.includes(songLang!));
    });
  },
  search: (songList, search: string) => {
    return searchList(songList, search);
  },
  duet: (songList, duet: boolean | null) => {
    if (duet === null) return songList;

    return songList.filter((song) => (duet ? song.tracksCount > 1 : song.tracksCount === 1));
  },
  instrumental: (songList, instrumental?: boolean) =>
    instrumental ? songList.filter((song) => !!song.instrumental) : songList,
  yearBefore: (songList, yearBefore: number) => {
    if (!yearBefore) return songList;

    return songList.filter((song) => Number(song.year) < yearBefore);
  },
  yearAfter: (songList, yearAfter: number) => {
    if (!yearAfter) return songList;

    return songList.filter((song) => Number(song.year) >= yearAfter);
  },
  edition: (songList, edition: string) => {
    const cleanEdition = clearString(edition);

    return cleanEdition.length
      ? songList.filter((song) => clearString(song.edition ?? '').includes(cleanEdition))
      : songList;
  },
  tag: (songList, tag: string) => songList.filter((song) => hasTag(song, tag)),
  recentlyUpdated: (songList) => {
    return songList.filter(isSongRecentlyUpdated);
  },
  specificSongs: (songList, specificSongs: string[], appliedFilters: AppliedFilters) => {
    if (isSearchApplied(appliedFilters)) return songList;

    const ids = new Set(specificSongs);
    return songList.filter((song) => ids.has(song.id));
  },
  additionalSongs: (songList, additionalSongIds: string[], _, list) => {
    if (additionalSongIds.length === 0) return songList;
    const additionalSongs = list.filter((song) => additionalSongIds.includes(song.id));
    return [...songList, ...additionalSongs.filter((song) => !songList.includes(song))];
  },
  // Language exclusion is applied separately before playlist filtering (in useSongListFilter's prefilteredList),
  // so by the time playlist filters run, excluded songs are already removed. This entry exists to satisfy
  // the AppliedFilters type but intentionally does nothing here.
  skipExcludedLanguages: (songList) => songList,
};

const applyFilters = (list: SongPreview[], appliedFilters: AppliedFilters): SongPreview[] => {
  return Object.entries(appliedFilters)
    .filter((filters): filters is [keyof AppliedFilters, FilterFunc] => filters[0] in filteringFunctions)
    .reduce((songList, [name, value]) => filteringFunctions[name](songList, value, appliedFilters, list), list);
};

export const useSongListFilter = (
  list: SongPreview[],
  popular: string[],
  additionalSong: string | null,
  artistSectionsEnabled = false,
) => {
  const [excludedLanguages] = useSettingValue(ExcludedLanguagesSetting);
  const prefilteredList = useMemo(
    () => applyFilters(list, { excludeLanguages: excludedLanguages ?? [] }),
    [list, excludedLanguages],
  );

  const [selectedPlaylist, setSelectedPlaylist] = useState<string | null>(
    new URLSearchParams(global.location?.search).get('playlist') ?? null,
  );

  // Derive the language selected via the "more-languages" picker from the URL-persisted playlist name.
  // e.g. 'language-Polish' → 'Polish', anything else → null
  const extraLanguage = selectedPlaylist?.startsWith(LANGUAGE_PLAYLIST_PREFIX)
    ? selectedPlaylist.slice(LANGUAGE_PLAYLIST_PREFIX.length)
    : null;

  const playlists = usePlaylists(prefilteredList, popular, extraLanguage, selectedPlaylist);

  const setPlaylist = (name: string) => {
    replaceSearchParam('playlist', name);

    setSelectedPlaylist(name);
  };

  const playlist = playlists.find((p) => p.name === selectedPlaylist) ?? playlists[0];
  const [filters, setFilters] = useState<AppliedFilters>(() => emptyFilters);

  // Auto-select the first playlist when none is set in the URL yet.
  useEffect(() => {
    if (selectedPlaylist === null && playlists.length > 0) {
      setPlaylist(playlists[0].name);
    }
  }, [selectedPlaylist, playlists]);

  useEffect(() => {
    setFilters(emptyFilters);
  }, [selectedPlaylist]);

  // Only while this playlist is selected; the player's own vocals choice still wins
  useEffect(() => {
    setPlaylistInstrumentalDefault(!!playlist?.preferInstrumental);
  }, [playlist?.preferInstrumental]);
  useEffect(() => () => setPlaylistInstrumentalDefault(false), []);

  const deferredFilters = useDeferredValue(filters);

  useEffect(() => warmHaystacks(list), [list]);

  const regularList = useMemo(
    () =>
      applyFilters(list, {
        // While a search is active the user searches the whole catalog, regardless of which
        // playlist is selected. Only hidden songs are dropped (excluded via `list` upstream);
        // the excludeLanguages filter also steps aside on search (see filteringFunctions).
        ...(isSearchApplied(deferredFilters) ? {} : (playlist?.filters ?? {})),
        ...deferredFilters,
        excludeLanguages: excludedLanguages ?? [],
      }),
    [list, deferredFilters, excludedLanguages, playlist],
  );
  const filteredList = useMemo(
    () => filteringFunctions.additionalSongs(regularList, additionalSong ? [additionalSong] : [], {}, list),
    [list, regularList, additionalSong],
  );
  const isTemporary = !!additionalSong && !regularList.some((song) => song.id === additionalSong);

  // A playlist's own rules (duets, no vocals, language...) without its song picks, so sections can show songs outside it
  const extrasLibrary = useMemo(() => {
    // A search has no sections, so it isn't run over the library a second time
    if (!artistSectionsEnabled || deferredFilters.search) return noSongs;
    const { specificSongs: _, additionalSongs: __, ...rules } = playlist?.filters ?? {};
    return applyFilters(prefilteredList, { ...rules, ...deferredFilters });
  }, [artistSectionsEnabled, prefilteredList, playlist, deferredFilters]);

  return {
    filters,
    /** The filters `filteredList` was built from, lagging `filters` while the list catches up */
    deferredFilters,
    filteredList: filteredList,
    setFilters,
    // The one actually shown: the saved one may be gone for good, or not be there until the songs and flags load
    selectedPlaylist: playlist?.name ?? selectedPlaylist,
    setSelectedPlaylist: setPlaylist,
    playlists,
    playlist,
    /** The library an artist section's extra songs come from */
    extrasLibrary,
    /** The additional song, when only being the additional one keeps it on the list */
    temporarySongId: isTemporary ? additionalSong : null,
  };
};
