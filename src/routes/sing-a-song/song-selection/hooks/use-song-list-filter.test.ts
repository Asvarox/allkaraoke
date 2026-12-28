import { renderHook } from '@testing-library/react';
import { act } from 'react';
import { beforeEach } from 'vitest';

import { SongPreview } from '~/interfaces';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import { generateSongPreview } from '~/modules/utils/test-utils';
import useFeatureFlag from '~/modules/utils/use-feature-flag';
import { useSongListFilter } from '~/routes/sing-a-song/song-selection/hooks/use-song-list-filter';

vi.mock('~/modules/utils/use-feature-flag', () => ({ default: vi.fn(() => false) }));

const list: SongPreview[] = [
  generateSongPreview([], { artist: 'diacritics characters', title: 'konik na biegunach', language: ['Polish'] }),
  generateSongPreview([], { artist: 'kombi', title: 'pokolenie', language: ['English'] }),
  generateSongPreview([], { artist: 'queen', title: "don't stop me now", language: ['Spanish'] }),
];

describe('useSongListFilter', () => {
  beforeEach(() => {
    global.location.search = '?playlist=All';
  });
  it('should return filtered list', () => {
    const { result } = renderHook(() => useSongListFilter(list, [], null));

    act(() => {
      result.current.setFilters({ search: 'koń' });
    });

    expect(result.current.filteredList).toContainEqual(list[0]);
    expect(result.current.filteredList).not.toContainEqual(list[1]);
    expect(result.current.filteredList).not.toContainEqual(list[2]);
  });

  it('should ignore lack of apostrophes and search through artist and title', () => {
    const { result } = renderHook(() => useSongListFilter(list, [], null));

    act(() => {
      result.current.setFilters({ search: 'queen dont' });
    });

    expect(result.current.filteredList).not.toContainEqual(list[0]);
    expect(result.current.filteredList).toContainEqual(list[2]);
  });

  it('should return all songs when search is empty', () => {
    const { result } = renderHook(() => useSongListFilter(list, [], null));

    act(() => {
      result.current.setFilters({ search: '          ' });
    });

    expect(result.current.filteredList).toEqual(list);
  });

  it('should include additional song even if the list does not contain it', () => {
    const { result } = renderHook(() => useSongListFilter(list, [], list[0].id));

    act(() => {
      result.current.setFilters({ language: 'Spanish' });
    });

    expect(result.current.filteredList).toContainEqual(list[2]);
    expect(result.current.filteredList).not.toContainEqual(list[1]);
    expect(result.current.filteredList).toContainEqual(list[0]);
  });

  it('should tell apart an additional song the list would contain anyway', () => {
    global.location.search = '?playlist=language-Polish';

    const inPlaylist = renderHook(() => useSongListFilter(list, [], list[0].id));
    const outsidePlaylist = renderHook(() => useSongListFilter(list, [], list[1].id));

    expect(inPlaylist.result.current.temporarySongId).toBeNull();
    expect(outsidePlaylist.result.current.temporarySongId).toBe(list[1].id);
  });

  it('should build the extras library only for artist sections and outside a search', () => {
    const { result: disabled } = renderHook(() => useSongListFilter(list, [], null));
    const { result: enabled } = renderHook(() => useSongListFilter(list, [], null, true));

    expect(disabled.current.extrasLibrary).toEqual([]);
    expect(enabled.current.extrasLibrary).toEqual(list);

    act(() => {
      enabled.current.setFilters({ search: 'queen dont' });
    });
    expect(enabled.current.extrasLibrary).toEqual([]);
  });

  it('should search the whole catalog, ignoring the selected playlist filters', () => {
    global.location.search = '?playlist=language-Polish';

    const { result } = renderHook(() => useSongListFilter(list, [], null));

    act(() => {
      result.current.setFilters({ search: 'queen dont' });
    });

    // list[2] is Spanish, so the Polish playlist would normally exclude it
    expect(result.current.filteredList).toContainEqual(list[2]);
    expect(result.current.filteredList).not.toContainEqual(list[0]);
  });

  describe("New Year's Eve playlist", () => {
    const taggedSong = generateSongPreview([], {
      artist: 'abba',
      title: 'mamma mia',
      tags: ['Party', "New Year's Eve"],
    });

    beforeEach(() => {
      vi.mocked(useFeatureFlag).mockImplementation((flag) => flag === FeatureFlags.NewYearsEve);
      global.location.search = '?playlist=new-years-eve';
    });
    afterEach(() => {
      vi.mocked(useFeatureFlag).mockImplementation(() => false);
    });

    it('should contain only the tagged songs', () => {
      const { result } = renderHook(() => useSongListFilter([...list, taggedSong], [], null));

      expect(result.current.playlist.name).toBe('new-years-eve');
      expect(result.current.filteredList).toEqual([taggedSong]);
    });

    it('should not be available when the feature flag is off', () => {
      vi.mocked(useFeatureFlag).mockImplementation(() => false);
      const { result } = renderHook(() => useSongListFilter([...list, taggedSong], [], null));

      expect(result.current.playlists.map(({ name }) => name)).not.toContain('new-years-eve');
    });

    it('should not be available when no song is tagged', () => {
      const { result } = renderHook(() => useSongListFilter(list, [], null));

      expect(result.current.playlists.map(({ name }) => name)).not.toContain('new-years-eve');
    });
  });

  it('should report the playlist actually shown when the saved one does not exist', () => {
    global.location.search = '?playlist=Christmas';

    const { result } = renderHook(() => useSongListFilter(list, [], null));

    expect(result.current.playlists.map(({ name }) => name)).not.toContain('Christmas');
    expect(result.current.selectedPlaylist).toBe(result.current.playlist.name);
  });

  it('should go back to the saved playlist once it becomes available', () => {
    const taggedSong = generateSongPreview([], { artist: 'abba', title: 'mamma mia', tags: ["New Year's Eve"] });
    global.location.search = '?playlist=new-years-eve';

    const { result, rerender } = renderHook(() => useSongListFilter([...list, taggedSong], [], null));
    expect(result.current.selectedPlaylist).not.toBe('new-years-eve');

    vi.mocked(useFeatureFlag).mockImplementation((flag) => flag === FeatureFlags.NewYearsEve);
    rerender();
    vi.mocked(useFeatureFlag).mockImplementation(() => false);

    expect(result.current.selectedPlaylist).toBe('new-years-eve');
  });

  it('should create a language-specific playlist entry when URL has language playlist', () => {
    global.location.search = '?playlist=language-Polish';

    const { result } = renderHook(() => useSongListFilter(list, [], null));

    const languagePlaylist = result.current.playlists.find((p) => p.name === 'language-Polish');
    expect(languagePlaylist).toBeDefined();
    expect(languagePlaylist?.filters).toMatchObject({ language: 'Polish', skipExcludedLanguages: true });
  });
});
