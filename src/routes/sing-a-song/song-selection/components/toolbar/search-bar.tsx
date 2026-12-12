import { AnimatePresence, motion } from 'motion/react';
import {
  ComponentRef,
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useHotkeys } from 'react-hotkeys-hook';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import { Input } from '~/modules/elements/input';
import events from '~/modules/game-events/game-events';
import { useEventEffect } from '~/modules/game-events/hooks';
import { REGULAR_ALPHA_CHARS } from '~/modules/hooks/use-keyboard';
import { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import { AppliedFilters } from '~/routes/sing-a-song/song-selection/hooks/use-song-list-filter';

interface SearchBarProps {
  filters: AppliedFilters;
  setFilters: Dispatch<SetStateAction<AppliedFilters>>;
  keyboardControl: boolean;
  keyboardNavRegister?: RegisterFunc;
  /** True while keyboard nav is active inside the toolbar — suppresses hotkeys that would interfere. */
  toolbarNavActive?: boolean;
  /** True when screen is xs (<640px) and search collapses to an icon */
  collapseSearch: boolean;
  /** The toolbar's control size: `mini` beside the song groups on a phone held upright */
  size: 'mini' | 'small';
  /** Called synchronously (via useLayoutEffect) when xs-expanded state changes, so Toolbar
   *  can show/hide the random button and playlists in the same paint frame. */
  onExpandedChange?: (expanded: boolean) => void;
}

export default function SearchBar({
  filters,
  setFilters,
  keyboardControl,
  keyboardNavRegister,
  toolbarNavActive = false,
  collapseSearch,
  size,
  onExpandedChange,
}: SearchBarProps) {
  const iconSize = size === 'mini' ? 5 : 6;
  const searchInput = useRef<ComponentRef<typeof Input>>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [mobileSearchVisible, setMobileSearchVisible] = useState(false);

  // The field keeps its own text so a key press repaints only the field; the list follows in a transition
  const [search, setSearchText] = useState(filters.search ?? '');
  const [isSearchPending, startSearchTransition] = useTransition();
  const setSearch = (value: string) => {
    setSearchText(value);
    startSearchTransition(() => setFilters((current) => ({ ...current, search: value })));
  };

  // Follow changes made elsewhere (a playlist switch clearing it, a remote search) once ours have landed
  useEffect(() => {
    if (!isSearchPending) setSearchText(filters.search ?? '');
  }, [filters.search, isSearchPending]);

  const closeSearch = () => {
    setSearch('');
    setMobileSearchVisible(false);
  };

  // When filter is cleared externally (e.g. playlist switch), sync the xs visible state
  useEffect(() => {
    if (!isFocused && collapseSearch) setMobileSearchVisible(!!search);
  }, [isFocused, search, collapseSearch]);

  const expanded = collapseSearch && mobileSearchVisible;

  // Effect Event: notify the parent with the latest callback without making it a dependency, so the
  // layout effect fires only when `expanded` changes, not whenever a fresh `onExpandedChange` arrives.
  const notifyExpandedChange = useEffectEvent((value: boolean) => {
    onExpandedChange?.(value);
  });

  // useLayoutEffect so Toolbar hides random+playlists in the same paint frame SearchBar expands,
  // preventing a layout shift where both the expanding input and other buttons are briefly visible.
  useLayoutEffect(() => {
    notifyExpandedChange(expanded);
  }, [expanded]);

  useHotkeys('down', () => searchInput.current?.element?.blur(), {
    enabled: isFocused,
    enableOnFormTags: ['INPUT'],
  });

  const onSearchSong = (e: KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setSearch(e.key);
  };

  useHotkeys(
    REGULAR_ALPHA_CHARS,
    (e) => {
      onSearchSong(e);
      setMobileSearchVisible(true);
    },
    { enabled: !search && keyboardControl && collapseSearch },
  );

  const onRemoteSearch = useCallback(
    (remoteSearch: string) => {
      if (keyboardControl) setFilters((current) => ({ ...current, search: remoteSearch }));
    },
    [keyboardControl, setFilters],
  );
  useEventEffect(events.remoteSongSearch, onRemoteSearch);

  useHotkeys(
    REGULAR_ALPHA_CHARS,
    (e) => {
      onSearchSong(e);
      searchInput.current?.element?.focus();
    },
    // Disabled during toolbar nav mode: the user is navigating between toolbar elements,
    // not trying to type into search.
    { enabled: !isFocused && keyboardControl && !toolbarNavActive },
    [search, toolbarNavActive],
  );

  // xs: animate between the collapsed icon and the full-width expanded input
  if (collapseSearch) {
    return (
      <AnimatePresence mode="wait" initial={false}>
        {expanded ? (
          <motion.div
            key="search-expanded"
            className="w-full"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.15 }}>
            <Input
              ref={searchInput}
              size={size}
              focused={false}
              label={<Icon icon="ic:baseline-search" size={iconSize} />}
              value={search}
              onChange={(val) => setSearch(val)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !search) closeSearch();
                if (e.key === 'Escape') closeSearch();
              }}
              placeholder="Search songs…"
              autoFocus
              className="w-full"
              adornment={<Input.IconButton icon="ic:baseline-close" aria-label="Close search" onClick={closeSearch} />}
              id="song-search"
              data-test="search-input"
            />
          </motion.div>
        ) : (
          <motion.div
            key="search-icon"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.15 }}>
            <Button
              size={size}
              type="button"
              aria-label="Search songs"
              className="shrink-0 animate-none"
              leftIcon={<Icon icon="ic:baseline-search" size={iconSize} />}
              {...keyboardNavRegister?.('search', () => setMobileSearchVisible(true), 'Search')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  // sm+: always-visible search input, no animation needed
  const searchNavProps = keyboardNavRegister?.('search', () => searchInput.current?.element?.focus(), 'Search');
  return (
    <div {...searchNavProps}>
      <Input
        ref={searchInput}
        size={size}
        focused={searchNavProps?.focused ?? false}
        label={<Icon icon="ic:baseline-search" size={5} />}
        value={search}
        onChange={(val) => setSearch(val)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={(e) => {
          // Blur the input (return to toolbar arrow-key navigation) on Enter or
          // Backspace-when-empty, so the user can navigate to other toolbar elements.
          if (e.key === 'Enter' || (e.key === 'Backspace' && !search)) {
            searchInput.current?.element?.blur();
          }
        }}
        placeholder="Search songs…"
        // Narrower on tablets, leaving the playlist selector room for its label
        className="max-lg:w-52"
        adornment={
          search ? (
            <Input.IconButton
              icon="ic:baseline-close"
              aria-label="Clear search"
              // The button never takes the focus itself, but the field may not have had it either —
              // clearing from a cold field should leave the caret ready for the next query.
              onClick={() => {
                setSearch('');
                searchInput.current?.element?.focus();
              }}
              data-test="clear-search"
            />
          ) : undefined
        }
        id="song-search"
        data-test="search-input"
      />
    </div>
  );
}
