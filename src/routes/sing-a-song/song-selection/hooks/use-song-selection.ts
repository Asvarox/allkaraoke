import { startTransition, useEffect, useLayoutEffect, useState } from 'react';

import { SongPreview } from '~/interfaces';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import { useOnlineSongSelection } from '~/modules/online/song-selection-context';
import { woosh } from '~/modules/sound-manager';
import { randomInt } from '~/modules/utils/random-value';
import startViewTransition from '~/modules/utils/start-view-transition';
import { isMoreTileId } from '~/routes/sing-a-song/song-selection/hooks/artist-sections';
import {
  closeExtendedPreview,
  openExtendedPreview,
  replaceSearchParam,
  useIsPreviewExtended,
} from '~/routes/sing-a-song/song-selection/hooks/extended-preview-url';
import useSongList from '~/routes/sing-a-song/song-selection/hooks/use-song-list';
import { useSongSelectionKeyboardNavigation } from '~/routes/sing-a-song/song-selection/hooks/use-song-selection-keyboard-navigation';
import useToolbarKeyboardNav from '~/routes/sing-a-song/song-selection/hooks/use-toolbar-keyboard-nav';

export default function useSongSelection(
  songs: SongPreview[],
  popular: string[],
  additionalSong: string | null,
  songsPerRow: number,
) {
  const cleanAdditionalSong = additionalSong?.replace('-new-group', '') ?? null;
  const {
    songList,
    groupedSongList,
    songSegments,
    expandArtistSection,
    unverifiedSongsLoading,
    setFilters,
    filters,
    deferredFilters,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
  } = useSongList(songs, popular, cleanAdditionalSong);
  // `keyboardControl === false` means the song preview is extended
  const keyboardControl = !useIsPreviewExtended();
  const [toolbarFocusMode, setToolbarFocusMode] = useState(false);
  const navigate = useSmoothNavigate();
  const online = useOnlineSongSelection();

  const handleKeyboardControl = (value: boolean, additionalUpdates?: () => void) => {
    // Closing may step back in history - the popstate's URL update joins this action (and its view transition)
    startViewTransition(async () => {
      if (value) await closeExtendedPreview();
      startTransition(() => {
        if (!value) openExtendedPreview();
        additionalUpdates?.();
      });
    });
    woosh.play(false);
  };

  const { row1Register, row2Register, focusRow1Element, focusRow2Element, setActiveRow } = useToolbarKeyboardNav({
    enabled: toolbarFocusMode,
    onExitDown: () => {
      // keyboardControl was never changed when entering toolbar mode,
      // so we only need to clear the toolbar flag to re-enable song list nav.
      setToolbarFocusMode(false);
    },
    onExitBackspace: () => (online ? online.onBack() : navigate('menu/')),
  });

  const onEnterToolbar = () => {
    // Do NOT call handleKeyboardControl(false) here — that would expand the song preview.
    // Disabling song list keyboard nav is done by passing keyboardControl && !toolbarFocusMode
    // to useSongSelectionKeyboardNavigation below.
    setToolbarFocusMode(true);
    setActiveRow(1);
    focusRow1Element('search');
  };

  const onEnterSongGroupsNav = (groupName: string) => {
    setToolbarFocusMode(true);
    setActiveRow(2);
    focusRow2Element(groupName);
  };

  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const expandSection = (moreTileId: string) => {
    const section = songSegments.find((segment) => segment.moreTileId === moreTileId)?.artistSection;
    if (!section) return;
    expandArtistSection(section.key);
    setPendingFocus(section.firstRevealedSongId);
  };

  const [selectedSongId, moveToSong, showFilters, setShowFilters, randomSong] = useSongSelectionKeyboardNavigation(
    // Disable song list nav while toolbar is focused, without affecting keyboardControl
    keyboardControl && !toolbarFocusMode,
    songSegments,
    (songId) => (isMoreTileId(songId) ? expandSection(songId) : handleKeyboardControl(false)),
    songList.length,
    filters,
    songsPerRow,
    onEnterToolbar,
    onEnterSongGroupsNav,
  );
  const cleanSelectedSongId = selectedSongId.replace('-new-group', '');

  // Focus lands on the first revealed song once the expanded section's rows are in
  useLayoutEffect(() => {
    if (pendingFocus === null) return;
    moveToSong(pendingFocus);
    setPendingFocus(null);
  }, [songSegments, pendingFocus, moveToSong]);

  const [preselected, setPreselected] = useState(false);
  if (!preselected && songList.length) {
    let songId = '';
    const newSong = songList.find((song) => song.isNew);
    if (additionalSong && songList.some((song) => song.id === cleanAdditionalSong)) songId = additionalSong;
    else if (newSong) songId = newSong.id;
    else songId = songList[randomInt(0, songList.length - 1)].id;

    moveToSong(songId);
    setPreselected(true);
  }

  useEffect(() => {
    if (additionalSong !== null) {
      setPreselected(false);
    }
  }, [additionalSong]);

  useEffect(() => {
    // While a section expands the cursor passes through other songs before it lands
    if (pendingFocus !== null) return;
    if (preselected && songList.length && songList.some((song) => song.id === cleanSelectedSongId)) {
      replaceSearchParam('song', selectedSongId!);
    }
  }, [preselected, selectedSongId, songList, cleanSelectedSongId, pendingFocus]);

  const focusedSongPreview = songList?.find((song) => song.id === cleanSelectedSongId);
  // A tile has no song: the last one stays, so its player isn't torn down and an online room keeps seeing it
  const [lastSongPreview, setLastSongPreview] = useState(focusedSongPreview);
  if (focusedSongPreview && focusedSongPreview !== lastSongPreview) setLastSongPreview(focusedSongPreview);
  const isMoreTileFocused = isMoreTileId(selectedSongId);
  const songPreview = isMoreTileFocused ? lastSongPreview : focusedSongPreview;
  return {
    groupedSongList,
    songSegments,
    expandSection,
    focusedSong: selectedSongId,
    moveToSong,
    setKeyboardControl: handleKeyboardControl,
    keyboardControl,
    toolbarFocusMode,
    row1Register,
    row2Register,
    onPlaylistSelectedInToolbar: () => {
      // Same as onExitDown: keyboardControl was never changed, just clear the toolbar flag.
      setToolbarFocusMode(false);
    },
    songPreview,
    isMoreTileFocused,
    songList: songList ?? [],
    unverifiedSongsLoading,
    filters,
    deferredFilters,
    setFilters,
    showFilters,
    setShowFilters,
    /** False until a song is picked to focus first - in the render that picks it, it still reads false */
    hasFocusedSong: preselected,
    randomSong,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
  };
}
