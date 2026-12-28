import posthog from 'posthog-js';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import events from '~/modules/game-events/game-events';
import { useEventEffect } from '~/modules/game-events/hooks';
import useKeyboard from '~/modules/hooks/use-keyboard';
import { menuBack, menuEnter, menuNavigate } from '~/modules/sound-manager';
import scrollIntoView from '~/modules/utils/scroll-into-view';
import { isViewTransitionRunning, whenViewTransitionFinished } from '~/modules/utils/start-view-transition';
import { HelpEntry } from '~/routes/keyboard-help/context';
import { ControlDescriptor, ControlInput, RemoteButtonIcon } from '~/routes/keyboard-help/controls';

import useKeyboardHelp from './use-keyboard-help';

/**
 * Where an element shows, not where it's laid out: its box clamped to every ancestor that clips it.
 * A control scrolled out of a column reads as sitting on the column's edge, instead of level with
 * whatever is beside the column at the height it would have had.
 */
const visibleRectOf = (element: Element) => {
  const rect = element.getBoundingClientRect();
  let { left, top, right, bottom } = rect;
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const box = parent.getBoundingClientRect();
    // Per axis: `overflow-x: clip` beside a visible `overflow-y` leaves the vertical extent showing
    if (overflowX !== 'visible') {
      left = Math.min(Math.max(left, box.left), box.right);
      right = Math.min(Math.max(right, box.left), box.right);
    }
    if (overflowY !== 'visible') {
      top = Math.min(Math.max(top, box.top), box.bottom);
      bottom = Math.min(Math.max(bottom, box.top), box.bottom);
    }
  }
  // Kept as a box: a hidden element's all-zero one is how the caller skips it
  return rect.width === 0 && rect.height === 0 ? rect : new DOMRect(left, top, right - left, bottom - top);
};

/**
 * todo: Bug: for some reason elementList is duplicated eg.
 * ['a', 'b', 'c', 'a', 'b', 'c']
 *
 * But still works even with dynamic elements :shrugs:
 */
// A confirmation takes the keyboard for itself: every other navigation on screen pauses while one is
// up, so Enter can't also fire whatever the screen underneath had remembered. Module-level rather
// than a context, because the screens that need pausing sit anywhere above the modal in the tree —
// usually not even aware of it (a singer's row opens the kick confirmation, the lobby has to pause).
// The latest claim is the one that holds: what opened last is on top, and closing it hands the keyboard back.
let exclusiveClaims: string[] = [];
const exclusiveListeners = new Set<() => void>();
const notifyExclusive = () => exclusiveListeners.forEach((listener) => listener());
const subscribeExclusive = (listener: () => void) => {
  exclusiveListeners.add(listener);
  return () => void exclusiveListeners.delete(listener);
};
const getExclusiveOwner = () => exclusiveClaims.at(-1) ?? null;
const useExclusiveOwner = () => useSyncExternalStore(subscribeExclusive, getExclusiveOwner);

/** Whether something on top (see `exclusive`) has the keyboard. For screens that use the bare `useKeyboard` */
export const useIsKeyboardClaimed = () => useExclusiveOwner() !== null;

interface Options {
  enabled?: boolean;
  /**
   * Claim the keyboard while enabled, pausing every other navigation. For screens that are meant to
   * be answered before anything else happens — a confirmation modal. With two of them up, only the
   * one that opened last is live.
   */
  exclusive?: boolean;
  onBackspace?: () => void;
  backspaceHelp?: string | null;
  /**
   * Which arrows move the selection. `horizontal`/`vertical` walk the registration order on one axis.
   * `horizontal-vertical` switches to spatial navigation instead — see `handleSpatialNavigation`.
   * The value doubles as the key of the arrow glyph shown in the on-screen keyboard help.
   */
  direction?: 'horizontal' | 'vertical' | 'horizontal-vertical';
  additionalHelp?: HelpEntry;
  /** Screen name mirrored to the remote mic, shown as the header above its keyboard (mirror mode). */
  title?: string;
  /** Glyph shown beside `title` on the remote; defaults to a generic keyboard icon. */
  titleIcon?: RemoteButtonIcon;
}

interface KeyboardAction {
  callback: () => void;
  label?: string;
  propName: string;
}

/** Applies a new value pushed from the remote to a value-bearing control (e.g. a text field). */
type ValueCallback = (value: string) => void;

/** Structural equality for committed control sets, so unchanged sets don't trigger a state update. */
const sameControls = (a: ControlDescriptor[], b: ControlDescriptor[]) =>
  a.length === b.length && JSON.stringify(a) === JSON.stringify(b);

export default function useKeyboardNav(options: Options = {}, debug = false) {
  const {
    enabled: enabledByCaller = true,
    exclusive = false,
    onBackspace,
    backspaceHelp = null,
    direction = 'vertical',
    additionalHelp = {},
    title,
    titleIcon,
  } = options;

  const claimId = useId();
  const exclusiveOwner = useExclusiveOwner();
  const enabled = enabledByCaller && (exclusiveOwner === null || exclusiveOwner === claimId);

  useEffect(() => {
    if (!exclusive || !enabledByCaller) return;
    exclusiveClaims = [...exclusiveClaims, claimId];
    notifyExclusive();
    return () => {
      exclusiveClaims = exclusiveClaims.filter((id) => id !== claimId);
      notifyExclusive();
    };
  }, [exclusive, enabledByCaller, claimId]);

  const [currentlySelected, setCurrentlySelected] = useState<string | null>(null);
  const elementList = useRef<string[]>([]);
  const newElementList = useRef<string[]>([]);
  const actions = useRef<Record<string, KeyboardAction>>({});
  // Value callbacks for value-bearing controls (e.g. text fields), keyed by register() name. Kept
  // separate from `actions` because they take the remote-supplied value rather than firing a tap.
  // Staged per render (`newValueActions`) and swapped in wholesale below, rather than accumulated:
  // a value edit can arrive from the phone long after the user typed it, and the screen may have
  // changed in between — rebuilding the registry each render means a control that is gone (or became
  // disabled, which returns from `register` before staging) can no longer be written to.
  const valueActions = useRef<Record<string, ValueCallback>>({});
  const newValueActions = useRef<Record<string, ValueCallback>>({});
  // Cleared at the START of every render (not in the effect below): React can render without flushing
  // our effect, and a buffer cleared only on commit would carry that render's entries into the next
  // one — resurrecting a control that has since disappeared. Assigning a fresh object also means the
  // set already handed to `valueActions` is never mutated afterwards.
  newValueActions.current = {};

  // Mirror mode: descriptors collected from register({ control }) calls during the current render;
  // the committed set lives in STATE (not a ref) so the `help` memo derives from the exact value
  // React rendered with — a ref would go stale and flap classic/mirror.
  const newControls = useRef<ControlDescriptor[]>([]);
  // Names registered with `remoteOnly` — they live in `newControls` (so they keep the author's
  // ordering on the phone) but have no on-screen element, so they're subtracted from the coverage
  // count below. A Set, not a counter, so a double render can't inflate it.
  const remoteOnlyNames = useRef<Set<string>>(new Set());
  // The mirror image of `remoteOnlyNames`: names registered with `hideOnRemote` exist on screen but
  // deliberately send no descriptor (e.g. "Edit song", which opens a whole editor the phone can't
  // drive). They'd otherwise read as missing coverage and drop the screen back to arrow mode, so
  // they're discounted from the on-screen side of the tally below.
  const screenOnlyNames = useRef<Set<string>>(new Set());
  // Same render-start reset as `newValueActions`, and for the same reason — but here it also fixes
  // ORDER: register() de-duplicates by name, so entries left over from a render whose effect never
  // flushed would pin the control order to whatever that earlier render happened to see, which may
  // not be the on-screen order. Rebuilding per render makes the mirrored list always follow JSX
  // order. Fresh instances also mean the set already handed to `committedControls` is never mutated.
  newControls.current = [];
  remoteOnlyNames.current = new Set();
  screenOnlyNames.current = new Set();
  const [committedControls, setCommittedControls] = useState<ControlDescriptor[]>([]);

  // Forces a re-render of this component so `register` can rebuild the mirrored set — see the
  // republish check in `register` for when and why that's needed.
  //
  // Deferred to a microtask because `register` runs during the CHILD's render, and React forbids
  // updating another component mid-render. Coalesced so a burst of changed controls costs one render.
  const [, requestRepublish] = useReducer((token: number) => token + 1, 0);
  const republishQueued = useRef(false);
  const scheduleRepublish = () => {
    if (republishQueued.current) return;
    republishQueued.current = true;
    queueMicrotask(() => {
      republishQueued.current = false;
      requestRepublish();
    });
  };

  const currentlySelectedActionLabel = actions.current[currentlySelected!]?.label;
  const help = useMemo<HelpEntry>(
    () =>
      committedControls.length > 0
        ? {
            // Mirror mode swaps the remote's arrow pad for the mirrored controls, but the on-screen
            // indicator (KeyboardHelpView) still needs [direction]/accept — arrow keys keep working
            // locally regardless of what the phone renders.
            mode: 'mirror',
            title,
            icon: titleIcon,
            [direction]: null,
            accept: currentlySelectedActionLabel ?? null,
            back: onBackspace ? backspaceHelp : undefined,
            controls: committedControls,
            ...additionalHelp,
          }
        : {
            mode: 'classic',
            title,
            [direction]: null,
            accept: currentlySelectedActionLabel ?? null,
            back: onBackspace ? backspaceHelp : undefined,
            ...additionalHelp,
          },
    // NOTE: `onBackspace` and `additionalHelp` are intentionally excluded — callers pass fresh values
    // each render (a new `() => …` and object literal), so including them would recompute `help`
    // every render and, via updateKeyboard, spin an infinite re-render loop. Their content is static.
    // `actions` is a stable ref, kept in the list for readability.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentlySelectedActionLabel, actions, backspaceHelp, direction, committedControls, title, titleIcon],
  );
  useKeyboardHelp(help, enabled);

  // Directly activate a mirrored control tapped on the remote mic — focus it and fire the exact
  // same callback used on-screen, so a phone tap === pressing Enter on the focused element.
  useEventEffect(events.remoteControlActivated, (name) => {
    if (!enabled) return;
    const action = actions.current[name];
    if (action) {
      // Remote-only controls have no on-screen element, so there's nothing to focus (and focusing a
      // name that isn't in `elementList` would strand arrow navigation).
      if (elementList.current.includes(name)) setCurrentlySelected(name);
      action.callback();
      menuEnter.play();
    }
  });

  // Apply a value edited on the remote mic to the matching value control (e.g. a text field). No
  // sound and no focus change — it's a continuous edit, not a discrete activation.
  useEventEffect(events.remoteControlValueChanged, (name, value) => {
    if (!enabled) return;
    valueActions.current[name]?.(value);
  });

  const handleEnter = () => {
    actions.current[currentlySelected!]?.callback();
    menuEnter.play();
  };

  const handleBackspace = () => {
    if (onBackspace) {
      menuBack.play();
      onBackspace();
    }
  };

  const handleNavigation = (direction: -1 | 1) => {
    const currentIndex = currentlySelected ? elementList.current.indexOf(currentlySelected) : 0;
    menuNavigate.play();

    setCurrentlySelected(elementList.current.at((currentIndex + direction) % elementList.current.length) ?? null);
  };

  const spanOf = (rect: DOMRect, axis: 'x' | 'y') =>
    axis === 'x' ? { start: rect.x, end: rect.x + rect.width } : { start: rect.y, end: rect.y + rect.height };
  const centerOf = (rect: DOMRect, axis: 'x' | 'y') => {
    const { start, end } = spanOf(rect, axis);
    return (start + end) / 2;
  };

  /**
   * Navigation by where things actually are on screen, for layouts that aren't a single list — the
   * main menu's tiles sit in ragged rows (two wide ones above five narrow ones), which no fixed
   * column count describes.
   *
   * Candidates are sorted into four buckets and the first non-empty one wins:
   *   1. ahead on this axis AND sharing a row/column band with the selection — the obvious neighbour;
   *   2. nothing ahead in the band, so wrap to the far end of that same band (Right off the last tile
   *      of a row returns to the first tile of THAT row, not to whatever happens to be leftmost);
   *   3. ahead but in another band, for layouts whose bands don't line up at all;
   *   4. anything at all, so a keypress at an edge is never a dead end on a TV remote.
   * Within a bucket the off-axis distance counts double, so of two equally distant candidates the one
   * lined up with the selection is the one that was meant.
   *
   * Measured per keypress rather than cached: registration order says nothing about position, and the
   * grid reflows with the viewport (and with `Sing online` appearing behind its feature flag).
   */
  const handleSpatialNavigation = (axis: 'x' | 'y', towards: -1 | 1) => {
    const currentRect = currentlySelected
      ? document.querySelector(`[data-test="${currentlySelected}"]`)?.getBoundingClientRect()
      : undefined;
    // Nothing measurable to move from (first keypress before anything focused, or a hidden element)
    // — fall back to walking the registration order, same as a one-dimensional screen.
    if (!currentRect) return handleNavigation(towards);

    const cross = axis === 'x' ? 'y' : 'x';
    const fromAlong = centerOf(currentRect, axis);
    const fromAcross = centerOf(currentRect, cross);
    const fromBand = spanOf(currentRect, cross);

    type Candidate = { name: string; score: number; laidOut: number; near: number; far: number };
    // Indexed by the bucket order described above.
    const buckets: Array<Candidate | null> = [null, null, null, null];

    for (const name of elementList.current) {
      if (name === currentlySelected) continue;
      const element = document.querySelector(`[data-test="${name}"]`);
      const rect = element ? visibleRectOf(element) : undefined;
      // A registered element can still be display:none (a responsive copy of the same control), and
      // an all-zero box would read as sitting in the top-left corner of the screen.
      if (!rect || (rect.width === 0 && rect.height === 0)) continue;

      const along = (centerOf(rect, axis) - fromAlong) * towards;
      const across = Math.abs(centerOf(rect, cross) - fromAcross);
      const band = spanOf(rect, cross);
      const aligned = Math.min(band.end, fromBand.end) - Math.max(band.start, fromBand.start) > 1;
      const isAhead = along > 1;

      // `along` is negative for anything behind, so the lowest score in a wrap bucket is the element
      // furthest back — exactly where wrapping should land.
      const score = along + across * 2;
      // Controls scrolled out of the same column all show on its edge, so they tie; the one laid out
      // nearest that edge — the next one the column would scroll to — wins
      const laidOut = (centerOf(element!.getBoundingClientRect(), axis) - fromAlong) * towards;
      const bucket = isAhead ? (aligned ? 0 : 2) : aligned ? 1 : 3;
      // How far ahead it starts and ends
      const { start, end } = spanOf(rect, axis);
      const [near, far] = towards === 1 ? [start, end] : [-end, -start];
      const best = buckets[bucket];
      // Of the neighbours, a whole row closer wins whatever the score: the centre of a wide control further
      // on can be more in line than those of the narrow ones before it
      const isRowCloser = bucket === 0 && !!best && far <= best.near;
      const isRowFurther = bucket === 0 && !!best && near >= best.far;
      if (
        !best ||
        isRowCloser ||
        (!isRowFurther && (score < best.score || (score === best.score && laidOut < best.laidOut)))
      ) {
        buckets[bucket] = { name, score, laidOut, near, far };
      }
    }

    const target = buckets.find(Boolean);
    if (!target) return;
    menuNavigate.play();
    setCurrentlySelected(target.name);
  };

  const arrowHandlers =
    direction === 'horizontal-vertical'
      ? {
          up: () => handleSpatialNavigation('y', -1),
          down: () => handleSpatialNavigation('y', 1),
          left: () => handleSpatialNavigation('x', -1),
          right: () => handleSpatialNavigation('x', 1),
        }
      : {
          [direction === 'vertical' ? 'up' : 'left']: () => handleNavigation(-1),
          [direction === 'vertical' ? 'down' : 'right']: () => handleNavigation(1),
        };

  useKeyboard(
    {
      ...arrowHandlers,
      accept: handleEnter,
      back: handleBackspace,
    },
    enabled,
    [currentlySelected, elementList.current],
  );

  let defaultSelection = '';

  // The nearest registered (non-disabled, non-decorative) neighbours of the current selection, by
  // registration order — not the wrap-around order `handleNavigation` uses, since a menu's "glow"
  // effect (Menu.tsx / index.css `menu-neighbour-glow`) shouldn't visually link the last item back
  // to the first. `null` at either end of the list, same as `elementList.current`'s own boundaries.
  const selectedIndex = currentlySelected ? elementList.current.indexOf(currentlySelected) : -1;
  const previousFocusableName = selectedIndex > 0 ? elementList.current[selectedIndex - 1] : null;
  const nextFocusableName =
    selectedIndex !== -1 && selectedIndex < elementList.current.length - 1
      ? elementList.current[selectedIndex + 1]
      : null;

  const register = (
    name: string,
    onActive: (e?: Event) => void,
    help?: string,
    isDefault = false,
    {
      propName = 'onClick',
      disabled = false,
      control,
      remoteOnly = false,
      hideOnRemote = false,
      onValueChange,
    }: {
      propName?: string;
      disabled?: boolean;
      control?: ControlInput;
      remoteOnly?: boolean;
      /**
       * Keep this control on screen but off the phone, without dropping the screen out of mirror
       * mode. For actions the remote genuinely can't carry out (e.g. opening the song editor).
       */
      hideOnRemote?: boolean;
      /** For value controls (e.g. `text`): applies a value pushed from the remote mic. */
      onValueChange?: ValueCallback;
    } = {},
  ) => {
    if (disabled) {
      return { disabled, focused: false };
    }

    if (onActive) actions.current[name] = { callback: onActive, label: help, propName };
    if (onValueChange) newValueActions.current[name] = onValueChange;

    // Collect a mirror descriptor when the caller (a Nav.* wrapper) supplied one. No `focused`
    // field — remote mics are touch-first, and omitting it also avoids republishing on host focus.
    if (control && !hideOnRemote) {
      const descriptor = { ...control, name } as ControlDescriptor;
      const existing = newControls.current.findIndex((c) => c.name === name);
      if (existing === -1) {
        newControls.current.push(descriptor);
        if (remoteOnly) remoteOnlyNames.current.add(name);
      } else {
        // Same name twice in one collection: a child re-rendered on its own, so this render never
        // cleared it. Refresh in place, keeping the entry's position in the on-screen order.
        newControls.current[existing] = descriptor;
      }
      // Republish check, against what was last PUBLISHED rather than against this render's
      // collection. A control's state often lives in a child (rate-song's checkboxes are state inside
      // RateSong, while the hook sits in PauseMenuContent), and on a child-only re-render nothing
      // here runs: the effect below never fires, so the phone keeps the stale value even though the
      // TV updates. The collection can't detect that on its own — React re-runs this render body
      // WITHOUT re-rendering children whenever a state update turns out to be a no-op (a hook
      // bailout, which also strips the effect), leaving the collection empty and every child-owned
      // descriptor looking brand new. `committedControls` is state, so it always reflects what the
      // phone actually has. Asking for a re-render replays the normal collect → commit → publish path.
      const published = committedControls.find((c) => c.name === name);
      if (published && !sameControls([published], [descriptor])) scheduleRepublish();
    }
    if (hideOnRemote) screenOnlyNames.current.add(name);

    // A remote-only control exists solely on the phone (e.g. a "back" affordance the screen doesn't
    // show), so it never joins the on-screen navigation list and has no props to hand back.
    if (remoteOnly) {
      return { disabled: false, focused: false };
    }

    if (!newElementList.current.includes(name)) {
      newElementList.current.push(name);
    }

    if (isDefault) {
      defaultSelection = name;
    }

    const focused = enabled && currentlySelected === name;

    return {
      focused,
      [propName]: onActive,
      $keyboardNavigationChangeFocus: handleNavigation,
      'data-test': name,
      ...(enabled
        ? {
            'data-focused': focused,
            'data-e2e-focused': focused,
            'data-next-focusable': name === nextFocusableName,
            'data-previous-focusable': name === previousFocusableName,
          }
        : {}),
    };
  };

  useEffect(() => {
    const scroll = () =>
      scrollIntoView(document.querySelector(`[data-test="${currentlySelected}"]`), { block: 'center' });
    if (!isViewTransitionRunning()) return scroll();
    // Inside a transition it would force a layout mid-render and scroll behind the frozen snapshot
    let cancelled = false;
    whenViewTransitionFinished().then(() => {
      if (!cancelled) scroll();
    });
    return () => {
      cancelled = true;
    };
  }, [currentlySelected]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const newElements = newElementList.current.filter((e) => !elementList.current.includes(e));
    debug && newElements.length && console.log('new elements', newElements);
    elementList.current = [...newElementList.current];

    // Mirror mode is all-or-nothing: only mirror when EVERY navigable element supplied a
    // descriptor. A partial set falls back to classic arrows so the phone is never misleading.
    // Remote-only descriptors are excluded from the tally — they have no on-screen element to cover.
    const collected = newControls.current;
    const screenControls = collected.length - remoteOnlyNames.current.size;
    // Controls explicitly hidden from the remote aren't expected to be covered, so they come off the
    // on-screen side of the comparison.
    const coverableElements = elementList.current.length - screenOnlyNames.current.size;
    const fullCoverage = collected.length > 0 && screenControls === coverableElements;
    if (collected.length > 0 && !fullCoverage && process.env.NODE_ENV !== 'production') {
      const message = `useKeyboardNav: partial mirror coverage (${screenControls}/${coverableElements} controls); falling back to arrows`;
      console.error(message);
      posthog.captureException(new Error(message));
    }
    // A COPY, not `collected` itself: `register` refreshes entries in place when a child re-renders
    // on its own, and handing the live array to state would let that mutation rewrite the committed
    // set too — the next comparison would then see "no change" and never publish.
    const nextControls = fullCoverage ? [...collected] : [];
    // Swap in this render's value callbacks, dropping any control that is no longer registered.
    valueActions.current = newValueActions.current;
    // Only update state when the committed set actually changed — an empty→empty no-op keeps classic
    // screens from re-registering (which would re-order them ahead of others in `.at(-1)` selection).
    setCommittedControls((prev) => (sameControls(prev, nextControls) ? prev : nextControls));

    newElementList.current.length = 0;

    if (!elementList.current.length) return;
    if (
      currentlySelected === null ||
      elementList.current.indexOf(currentlySelected) === -1 ||
      newElements.includes(defaultSelection)
    ) {
      setCurrentlySelected(defaultSelection || elementList.current[0]);
    }
  });

  const focusElement = (name: string) => {
    if (elementList.current.includes(name)) setCurrentlySelected(name);
  };

  return {
    focusElement,
    focused: currentlySelected,
    register,
  };
}

export type RegisterFunc = ReturnType<typeof useKeyboardNav>['register'];

/** Takes the arrow-out handler off what `register` returns, for a control that would pass it to the
 * DOM (a plain `Input`). One that wants it, to leave the field on an arrow key, gets `changeFocus`. */
export const splitNavProps = (props: ReturnType<RegisterFunc>) => {
  const { $keyboardNavigationChangeFocus: changeFocus, ...navProps } = props as ReturnType<RegisterFunc> & {
    $keyboardNavigationChangeFocus?: (direction: -1 | 1) => void;
  };

  return { changeFocus, navProps };
};

/**
 * Shares a screen's `register` with its subtree so controls (and nested components) don't need it
 * drilled through props. Provide it with `<KeyboardNavContext value={register}>` and read it with
 * `useRegister()`. Mirrors the `KeyboardHelpContext` pattern used elsewhere.
 */
export const KeyboardNavContext = createContext<RegisterFunc | null>(null);

/** Returns the nearest provided `register`. `optional` returns null instead of throwing when absent. */
export function useRegister(optional = false): RegisterFunc {
  const register = useContext(KeyboardNavContext);
  if (!register && !optional) {
    throw new Error('useRegister must be used within a <KeyboardNavContext> (from useKeyboardNav)');
  }
  return register as RegisterFunc;
}
