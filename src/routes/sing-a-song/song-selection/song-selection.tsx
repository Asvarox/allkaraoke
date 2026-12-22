import isMobile from 'is-mobile';
import {
  ComponentProps,
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { Link } from 'wouter';

import { SingSetup, SongPreview as SongPreviewEntity } from '~/interfaces';
import { Skeleton } from '~/modules/elements/akui/skeleton';
import { useBackground } from '~/modules/elements/background-context';
import events from '~/modules/game-events/game-events';
import { useEventEffect } from '~/modules/game-events/hooks';
import useAfterViewTransition from '~/modules/hooks/use-after-view-transition';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import useBlockScroll from '~/modules/hooks/use-block-scroll';
import useKeyboard from '~/modules/hooks/use-keyboard';
import useKeyboardHelp from '~/modules/hooks/use-keyboard-help';
import useSmoothNavigate, { buildUrl } from '~/modules/hooks/use-smooth-navigate';
import useViewportSize from '~/modules/hooks/use-viewport-size';
import { useOnlineSongSelection } from '~/modules/online/song-selection-context';
import { useSetlist } from '~/modules/songs/hooks/use-setlist';
import LayoutGame from '~/routes/layout-game';
import {
  ArtistMoreTile,
  ArtistSectionHeader,
  ArtistSectionPanel,
  SectionSeparator,
} from '~/routes/sing-a-song/song-selection/components/artist-section';
import { Components } from '~/routes/sing-a-song/song-selection/components/custom-virtualization';
import { SongCard } from '~/routes/sing-a-song/song-selection/components/song-card';
import { SongGroupHeader } from '~/routes/sing-a-song/song-selection/components/song-group-header';
import SongGroupsNavigation from '~/routes/sing-a-song/song-selection/components/song-groups-navigation';
import SongPreview from '~/routes/sing-a-song/song-selection/components/song-preview';
import Toolbar from '~/routes/sing-a-song/song-selection/components/toolbar';
import { useIsSearchSettling } from '~/routes/sing-a-song/song-selection/components/use-song-preview-video';
import {
  VirtualizedList,
  VirtualizedListMethods,
} from '~/routes/sing-a-song/song-selection/components/virtualized-list';
import { mergeSegments } from '~/routes/sing-a-song/song-selection/hooks/artist-sections';
import useRemoteSongSelectionMirror from '~/routes/sing-a-song/song-selection/hooks/use-remote-song-selection-mirror';
import { SongGroup } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';
import useSongSelection from '~/routes/sing-a-song/song-selection/hooks/use-song-selection';
import useSongSelectionData, {
  SongSelectionData,
} from '~/routes/sing-a-song/song-selection/hooks/use-song-selection-data';
import { SONG_SELECTION_HELP } from '~/routes/sing-a-song/song-selection/hooks/use-song-selection-keyboard-navigation';
import useVisibleSongGroups from '~/routes/sing-a-song/song-selection/hooks/use-visible-song-groups';
import { getSongIdWithNew } from '~/routes/sing-a-song/song-selection/utils/get-song-id-with-new';
import { cn } from '~/utils/cn';

interface Props {
  onSongSelected: (songSetup: SingSetup & { song: SongPreviewEntity }) => void;
  preselectedSong: string | null;
  /** Reports the currently focused song as the user browses (used by online mode to share it). */
  onSongFocused?: (song: SongPreviewEntity | undefined) => void;
}

declare global {
  var __songList:
    | {
        scrollToSong: (songId: string) => boolean;
      }
    | undefined;
}

// The preview sits in the virtualized row's box, while a card's own row can be positioned (artist sections)
const offsetLeftInRow = (song: HTMLElement) => {
  let left = 0;
  for (let element: HTMLElement | null = song; element && !element.hasAttribute('data-virtualized-index');) {
    left += element.offsetLeft;
    element = element.offsetParent as HTMLElement | null;
  }
  return left;
};

export default function SongSelection(props: Props) {
  useBackgroundMusic(false);
  useBackground(true);
  useBlockScroll();
  const data = useSongSelectionData();
  const { width } = useViewportSize();
  // A navigation into the list runs inside a view transition, which freezes the page until the new
  // screen renders - so it renders the light shell, and the list only once the transition is over
  const afterTransition = useAfterViewTransition();

  // Deferred (starting from the shell), so the list mounts in an interruptible render - also when it mounts with
  // the data at hand, e.g. coming back from a song
  const listData = useDeferredValue(afterTransition && width ? data : null, null);
  // The help bar and the toolbar's help button are in the transition's snapshot, so they show the list's help already
  useKeyboardHelp(SONG_SELECTION_HELP, !listData);
  const navigate = useSmoothNavigate();
  const online = useOnlineSongSelection();
  useKeyboard({ back: () => (online ? online.onBack() : navigate('menu/')) }, !listData);

  // One app toolbar for both, so its state (an open QR dialog, say) survives the list arriving
  return <LayoutGame>{listData ? <SongSelectionList {...props} {...listData} /> : <SongSelectionShell />}</LayoutGame>;
}

/** Card sizes for the viewport, shared by the list and its skeleton */
function useSongListLayout() {
  const { width, handleResize } = useViewportSize();

  // Breakpoints: <640px → 1 card, 640–1023px → 2 cards, ≥1024px → 3 cards (max 3 per row)
  const songsPerRow = width < 640 ? 1 : width < 1024 ? 2 : 3;
  // Gap and padding scale linearly with viewport width (capped at 1440px content width)
  const effectiveWidth = Math.min(width, 1440);
  const listGap = Math.max(8, Math.round(effectiveWidth * 0.02));
  const listPadding = Math.max(8, Math.round(effectiveWidth * 0.02));

  const listWidth = effectiveWidth - listPadding * 2;
  const songEntryWidth = (listWidth - (songsPerRow - 1) * listGap) / songsPerRow;
  // Portrait card: 16:9 thumbnail on top + fixed-height text section below
  const CARD_METADATA_HEIGHT_PX = 120;
  const songEntryHeight = songEntryWidth * (9 / 16) + CARD_METADATA_HEIGHT_PX;
  const songGroupHeight = songEntryHeight / 2.5;
  const artistHeaderHeight = Math.max(52, Math.floor(songGroupHeight * 0.45));
  const sectionSeparatorHeight = listGap * 2;
  // Whole pixels, shared with the section panel so its pieces meet without a seam
  const artistHeaderGap = Math.round(listGap * 0.3);

  const cssVariables = {
    '--song-group-header-height': `${Math.floor(songGroupHeight)}px`,
    '--artist-header-height': `${artistHeaderHeight}px`,
    '--section-separator-height': `${sectionSeparatorHeight}px`,
    '--artist-header-gap': `${artistHeaderGap}px`,
    '--song-entry-width': `${Math.floor(songEntryWidth)}px`,
    '--song-entry-height': `${Math.floor(songEntryHeight)}px`,
    '--song-list-gap': `${listGap}px`,
    '--song-list-padding-left': `${listPadding}px`,
    '--song-list-padding-right': `${listPadding}px`,
  } as React.CSSProperties;

  return {
    width,
    handleResize,
    songsPerRow,
    listGap,
    songEntryWidth,
    songEntryHeight,
    songGroupHeight,
    artistHeaderHeight,
    sectionSeparatorHeight,
    artistHeaderGap,
    cssVariables,
  };
}

/** What the song list looks like before its songs render: the toolbar strip and placeholder cards */
function SongSelectionShell() {
  const { songsPerRow, cssVariables } = useSongListLayout();

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={cssVariables} data-test="song-list-shell">
      <div className={TOOLBAR_STRIP_CLASSES}>
        <div className={cn(TOOLBAR_CONTENT_CLASSES, 'pointer-events-none')}>
          {/* Same heights as the toolbar's two rows, whose controls grow a size from md up */}
          <Skeleton className="h-10 w-full rounded-xl bg-black/45 md:h-12.5" />
          <Skeleton className="h-10 w-full rounded-xl bg-black/45" />
        </div>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <SongListSkeleton songsPerRow={songsPerRow} rows={4} />
      </div>
    </div>
  );
}

function SongListSkeleton({ songsPerRow, rows }: { songsPerRow: number; rows: number }) {
  return (
    <div style={{ paddingTop: 80 }}>
      <GroupRow>
        <SongGroupHeader />
      </GroupRow>
      {new Array(rows).fill(0).map((_, i) => (
        <ListRow key={i}>
          {new Array(songsPerRow).fill(0).map((_, j) => (
            <Skeleton
              key={j}
              className="flex-none rounded-2xl bg-black/45"
              style={{
                flexBasis: 'var(--song-entry-width)',
                width: 'var(--song-entry-width)',
                height: 'var(--song-entry-height)',
              }}
            />
          ))}
        </ListRow>
      ))}
    </div>
  );
}

const TOOLBAR_STRIP_CLASSES =
  'z-chrome fixed top-0 right-0 left-0 flex flex-col border-b border-white/10 bg-slate-950/50 pt-2 pb-2 backdrop-blur-md';
const TOOLBAR_CONTENT_CLASSES =
  'mx-auto flex w-full max-w-360 flex-col gap-2 pr-(--song-list-padding-right) pl-(--song-list-padding-left)';

function SongSelectionList({
  onSongSelected,
  preselectedSong,
  onSongFocused,
  songs,
  popular,
}: Props & SongSelectionData) {
  const setlist = useSetlist();
  const [additionalSong, setAdditionalSong] = useState<string | null>(preselectedSong);
  const list = useRef<VirtualizedListMethods | null>(null);
  const {
    width,
    handleResize,
    songsPerRow,
    listGap,
    songEntryWidth,
    songEntryHeight,
    songGroupHeight,
    artistHeaderHeight,
    sectionSeparatorHeight,
    artistHeaderGap,
    cssVariables,
  } = useSongListLayout();

  const {
    focusedSong,
    moveToSong,
    songSegments,
    expandSection,
    keyboardControl,
    toolbarFocusMode,
    row1Register,
    row2Register,
    onPlaylistSelectedInToolbar,
    songPreview,
    isMoreTileFocused,
    setKeyboardControl,
    setFilters,
    filters,
    deferredFilters,
    showFilters,
    hasFocusedSong,
    unverifiedSongsLoading,
    randomSong,
    selectedPlaylist,
    setSelectedPlaylist,
    playlists,
    songList,
  } = useSongSelection(songs, popular, additionalSong, songsPerRow);
  // Kept here rather than in the preview, which remounts when the list swaps to its loading skeleton
  const isSearchSettling = useIsSearchSettling(filters.search ?? '');
  const songPreviewInGroup = useMemo(
    () =>
      songSegments
        .map((group) => group.songs)
        .flat()
        .find((song) => song.song.id === songPreview?.id),
    [songPreview, songSegments],
  );

  useEffect(() => {
    onSongFocused?.(songPreview);
  }, [songPreview, onSongFocused]);

  const selectedPlaylistData = useMemo(
    () => playlists.find((playlist) => playlist.name === selectedPlaylist),
    [playlists, selectedPlaylist],
  );

  const expandSong = useCallback(() => setKeyboardControl(false), [setKeyboardControl]);
  // Tapping a song on touch devices opens its preview right away; on desktop the first click only moves focus.
  const instantSongPreview = useMemo(() => isMobile(), []);
  const selectAndExpandSong = useCallback(
    (songId: string) => {
      moveToSong(songId);
      expandSong();
    },
    [moveToSong, expandSong],
  );

  const container = useRef<HTMLDivElement>(null);

  // A search with no regular results waits on the unverified songs: the list shows a placeholder and the nav
  // row empties - the swap happens once, here, so the row, the observer and the remote-mic mirror agree.
  // One group per letter, with the songs an artist section revealed
  const letterGroups = useMemo(() => mergeSegments(songSegments), [songSegments]);
  const navGroups = unverifiedSongsLoading ? [] : letterGroups;
  const visibleGroups = useVisibleSongGroups(container, navGroups);

  const scrollToGroup = useCallback(
    (group: SongGroup) => {
      if (group.songs.length === 0) return;

      moveToSong(getSongIdWithNew(group.songs[0], group));
      // wait for the song to be selected and scrolled into view - then override the scroll and scroll to the group instead
      setTimeout(() => list.current?.scrollToGroup(group.name), 20);
    },
    [moveToSong],
  );

  useRemoteSongSelectionMirror({
    playlists,
    selectedPlaylist,
    groupedSongList: navGroups,
    visibleGroups,
    focusedSong,
  });

  useEventEffect(events.remotePlaylistSelected, (name) => setSelectedPlaylist(name), [setSelectedPlaylist]);

  useEventEffect(
    events.remoteSongGroupSelected,
    (name) => {
      const group = navGroups.find((candidate) => candidate.name === name);
      if (group) scrollToGroup(group);
    },
    [navGroups, scrollToGroup],
  );

  // API for Playwright as with virtualization it's super tricky to test
  useEffect(() => {
    global.__songList = {
      scrollToSong: (songId: string) => {
        // If the song is in a new group, we need to remove the '-new-group' suffix
        const [cleanSongId] = songId.split('-new-group');
        const isNewGroup = songId.endsWith('-new-group');
        const songGroup = letterGroups.find(
          (group) => !!group.isNew === isNewGroup && group.songs.some((song) => song.song.id === cleanSongId),
        );

        if (songGroup) {
          list.current?.scrollToSongInGroup(songId, 'instant');
          return true;
        }
        return false;
      },
    };

    return () => {
      delete global.__songList;
    };
  }, [letterGroups]);

  const [{ previewTop, previewLeft }, setPreviewPosition] = useState(() => ({
    previewTop: 0,
    previewLeft: 0,
  }));
  useEffect(() => {
    const song = document.querySelector<HTMLDivElement>(`[data-song-id="${CSS.escape(focusedSong)}"]`);
    if (!hasFocusedSong) return;
    if (song) {
      const position = list.current?.getSongPosition(focusedSong);
      setPreviewPosition({
        previewTop: position?.y ?? 0,
        previewLeft: offsetLeftInRow(song),
      });
      list.current?.scrollToSongInGroup(focusedSong);
    } else {
      console.warn(`!!!!!!!!!!!! Song not found "${focusedSong}" !!!!!!!!!!!!`, focusedSong, 'focusedSong');
    }
  }, [focusedSong, hasFocusedSong, width, songList, songSegments]);

  // `focusedSong` is read latest: it has its own scroll effect above
  const scrollToFocusedSong = useEffectEvent(() => {
    if (hasFocusedSong) list.current?.scrollToSongInGroup(focusedSong, 'auto');
  });
  useLayoutEffect(() => {
    handleResize(); // Recalculate width/height to account possible scrollbar appearing
    scrollToFocusedSong();
  }, [width, selectedPlaylist, filters.search, hasFocusedSong, handleResize]);

  const navigate = useSmoothNavigate();
  useHotkeys(
    'Shift + E',
    () => {
      if (document.fullscreenElement !== null) {
        document.exitFullscreen().catch(console.warn);
      }
      if (songPreview?.isUnverifiedSong && songPreview.sharedSongId) {
        navigate(
          buildUrl(`edit/song/`, {
            playlist: null,
            step: 'sync',
            song: null,
            externalSong: songPreview.sharedSongId,
          }),
        );
      } else {
        navigate(
          buildUrl(`edit/song/`, {
            playlist: null,
            step: 'metadata',
            externalSong: null,
          }),
        );
      }
    },
    [navigate, songPreview],
  );

  useEventEffect(
    events.remoteSongSelected,
    async (songId) => {
      const isSongOnTheList = songList.some((song) => song.id === songId);
      if (!isSongOnTheList) {
        return setKeyboardControl(false, () => {
          setAdditionalSong(songId);
        });
      }
      if (focusedSong !== songId) moveToSong(songId);
      if (keyboardControl) expandSong();
    },
    [songList, focusedSong, keyboardControl, expandSong, moveToSong],
  );

  if (keyboardControl && additionalSong && additionalSong !== focusedSong && hasFocusedSong) {
    setAdditionalSong(null);
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden" style={cssVariables}>
      <div className={TOOLBAR_STRIP_CLASSES}>
        <div className={TOOLBAR_CONTENT_CLASSES}>
          <Toolbar
            filters={filters}
            setFilters={setFilters}
            onRandom={randomSong}
            playlists={playlists}
            selectedPlaylist={selectedPlaylist}
            setSelectedPlaylist={setSelectedPlaylist}
            keyboardControl={keyboardControl}
            keyboardNavRegister={row1Register}
            onPlaylistSelected={onPlaylistSelectedInToolbar}
            toolbarNavActive={toolbarFocusMode}
            groupsNavRegister={row2Register}
            groupsNavigation={
              <SongGroupsNavigation
                groupedSongList={navGroups}
                visibleGroups={visibleGroups}
                keyboardNavRegister={row2Register}
                focusedSong={focusedSong}
                onScrollToGroup={scrollToGroup}
              />
            }
          />
        </div>
      </div>
      <div
        className={`relative flex-1 overflow-auto transition-opacity duration-500 ${showFilters || toolbarFocusMode ? 'opacity-50' : ''}`}
        data-test="song-list-container"
        ref={container}>
        {unverifiedSongsLoading ? (
          <SongListSkeleton songsPerRow={songsPerRow} rows={1} />
        ) : (
          <VirtualizedList
            focusedSong={focusedSong}
            topPadding={80}
            // A playlist or filter change (often from a phone, which doesn't count as input here) swaps the rows
            contentKey={`${selectedPlaylist}:${JSON.stringify(deferredFilters)}`}
            ListRowWrapper={ListRow}
            GroupRowWrapper={GroupRow}
            ref={list}
            groups={songSegments}
            itemHeight={Math.floor(songEntryHeight) + listGap}
            groupHeight={Math.floor(songGroupHeight) + listGap}
            getGroupHeight={(group) => {
              const separator = group.separatorBefore ? sectionSeparatorHeight : 0;
              if (group.segment === 'plain') return separator;
              if (group.segment === 'artist') return separator + artistHeaderHeight + artistHeaderGap;
              return Math.floor(songGroupHeight) + listGap;
            }}
            components={components}
            renderGroup={(group) =>
              group.segment === 'plain' ? (
                group.separatorBefore && <SectionSeparator />
              ) : group.artistSection ? (
                <ArtistSectionHeader key={group.artistSection.key} section={group.artistSection} />
              ) : (
                <SongGroupHeader key={group.name} group={group} />
              )
            }
            renderMoreTile={(group) => {
              const tileId = group.moreTileId!;
              const isFocused = !showFilters && keyboardControl && tileId === focusedSong;
              return (
                <ArtistMoreTile
                  key={tileId}
                  section={group.artistSection!}
                  tileId={tileId}
                  focused={isFocused}
                  onClick={() => expandSection(tileId)}
                />
              );
            }}
            perRow={songsPerRow}
            renderItem={(songItem, group) => {
              const songId = getSongIdWithNew(songItem, group);
              const isFocused = songId === focusedSong;
              return (
                <SongListEntry
                  {...(showFilters || !keyboardControl ? { 'data-unfocusable': true } : {})}
                  isPopular={songItem.isPopular}
                  key={songItem.song.id}
                  song={songItem.song}
                  handleClick={isFocused ? expandSong : instantSongPreview ? selectAndExpandSong : moveToSong}
                  focused={!showFilters && keyboardControl && isFocused}
                  songId={songId}
                  groupLetter={group.name}
                  data-song-index={songItem.index}
                  data-song-id={songId}
                  data-focused={!showFilters && keyboardControl && isFocused}
                  data-test={`song-${getSongIdWithNew(songItem, group)}`}
                  data-group={group.name}
                />
              );
            }}
            placeholder={
              <div
                className="invisible flex-none rounded-2xl"
                style={{
                  flexBasis: 'var(--song-entry-width)',
                  width: 'var(--song-entry-width)',
                  height: 'var(--song-entry-height)',
                }}
              />
            }
            context={{
              songPreviewProps: {
                isPopular: !!songPreviewInGroup?.isPopular,
                keyboardControl: !keyboardControl,
                onPlay: onSongSelected,
                onExitKeyboardControl: () => setKeyboardControl(true),
                onExpand: expandSong,
                isSearchSettling,
                isPaused: isMoreTileFocused,
                songPreview,
                top: previewTop,
                left: previewLeft,
                width: Math.floor(songEntryWidth),
                height: Math.floor(songEntryHeight),
              },
            }}
            Footer={
              selectedPlaylistData?.footerComponent ??
              (setlist.isEditable ? (
                <div className="typography mt-auto pt-20 text-center text-lg sm:text-xl">
                  Missing a song? Try{' '}
                  <Link to="convert/" asChild>
                    <a>adding one</a>
                  </Link>{' '}
                  yourself!
                </div>
              ) : null)
            }
          />
        )}
      </div>
    </div>
  );
}

type RowProps = ComponentProps<'div'> & { group?: SongGroup; isLastRow?: boolean };

const ListRow = ({ children, group, isLastRow, ...props }: RowProps) => (
  <div {...props} className={`relative mb-(--song-list-gap) ${props.className ?? ''}`}>
    <div className="relative isolate mx-auto flex max-w-360 flex-nowrap gap-(--song-list-gap) pr-(--song-list-padding-right) pl-(--song-list-padding-left)">
      {group?.segment === 'artist' && <ArtistSectionPanel part={isLastRow ? 'bottom' : 'middle'} />}
      {children}
    </div>
  </div>
);

const GroupRow = ({ children, group, isLastRow: _, ...props }: RowProps) => (
  <div {...props} className={`mb-(--song-list-gap) ${props.className ?? ''}`}>
    <div className="relative isolate mx-auto flex max-w-360 flex-nowrap gap-(--song-list-gap) pr-(--song-list-padding-right) pl-(--song-list-padding-left)">
      {group?.segment === 'artist' && <ArtistSectionPanel part="top" />}
      {children}
    </div>
  </div>
);

interface SongListEntryProps extends ComponentProps<typeof SongCard> {
  focused: boolean;
  songId?: string;
  groupLetter?: string;
  handleClick?: (songId: string, groupLetter?: string) => void;
}

const SongListEntry = memo(({ focused: isFocused, songId, groupLetter, handleClick, ...props }: SongListEntryProps) => {
  const onClickCallback = useCallback(
    () => (handleClick ? handleClick(songId!, groupLetter) : undefined),
    [handleClick, songId, groupLetter],
  );

  return (
    <SongCard
      {...props}
      focused={isFocused}
      onClick={handleClick ? onClickCallback : undefined}
      className={cn(
        'flex-none cursor-pointer transition-all duration-300',
        isFocused ? 'z-2' : 'hover:border-white/20',
        props.className,
      )}
      style={{
        flexBasis: 'var(--song-entry-width)',
        width: 'var(--song-entry-width)',
        height: 'var(--song-entry-height)',
        ...props.style,
      }}>
      <SongCard.Thumbnail />
      <SongCard.Footer>
        <SongCard.SongTitle />
        <SongCard.Artist />
        <SongCard.Badges>
          <SongCard.Badges.Flag />
          <SongCard.Badges.Duet />
          <SongCard.Badges.Instrumental />
          <SongCard.Badges.Stats compact />
        </SongCard.Badges>
      </SongCard.Footer>
    </SongCard>
  );
});
SongListEntry.displayName = 'SongListEntry';

const components: Components<{
  songPreviewProps: Omit<ComponentProps<typeof SongPreview>, 'songPreview'> & { songPreview?: SongPreviewEntity };
}> = {
  Header: ({ context }) => (
    <>
      <div />
      {context?.songPreviewProps.songPreview && (
        <SongPreview {...context.songPreviewProps} songPreview={context.songPreviewProps.songPreview} />
      )}
    </>
  ),
  EmptyPlaceholder: () => (
    <div className="typography flex h-[30vh] flex-1 items-center justify-center text-xl sm:text-4xl">
      No songs found
    </div>
  ),
};
