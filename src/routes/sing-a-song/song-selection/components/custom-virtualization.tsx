import {
  CSSProperties,
  ForwardedRef,
  ReactNode,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface ItemPosition {
  type: 'group' | 'item';
  bottom: number;
  index: number;
  groupIndex: number;
}

export interface CustomVirtualizedListMethods {
  getItemPositionY: (index: number) => number;
  scrollTo: (pos: number) => void;
  scrollToIndex: (index: number, behavior?: ScrollToOptions['behavior']) => Promise<void>;
  scrollToGroup: (groupIndex: number, behavior?: ScrollToOptions['behavior']) => Promise<void>;
}

export interface Components<T> {
  Header?: (props: { context?: T }) => ReactNode;
  EmptyPlaceholder?: (props: { context?: T }) => ReactNode;
}

interface Props<T> {
  forceRenderItem: number;
  overScan: number;
  groupHeaderHeight: number;
  /** Per-group header heights, overriding `groupHeaderHeight` */
  groupHeaderHeights?: number[];
  /** The `data-virtualized-group` value per group, when several groups count as one for observers */
  groupIds?: number[];
  itemHeight: number;
  topPadding?: number;
  itemContent: (
    index: number,
    groupIndex: number,
    props?: { style?: CSSProperties } & Record<`data-${string}`, string | number>,
  ) => ReactNode;
  groupContent: (index: number, props?: { style: CSSProperties }) => ReactNode;
  components: Components<T>;
  Footer?: ReactNode;
  context: T;
  groupSizes: number[];
  /** Changing it remounts the rows, so new content appears instead of moving the rows on screen (a layout shift) */
  contentKey?: string;
  ref?: ForwardedRef<CustomVirtualizedListMethods>;
}

const isBetween = (value: number, min: number, max: number) => value >= min && value < max;

/** Index of the first item whose bottom is below `y` (the positions are sorted), or the length if none is */
function firstItemBelow(items: ItemPosition[], y: number) {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (items[middle].bottom > y) high = middle;
    else low = middle + 1;
  }
  return low;
}

export function CustomVirtualization<T>(props: Props<T>) {
  const viewportElementRef = useRef<HTMLDivElement | null>(null);
  const headerHeight = (groupIndex: number) => props.groupHeaderHeights?.[groupIndex] ?? props.groupHeaderHeight;

  const itemsPositions = useMemo(() => {
    const sizes: ItemPosition[] = [];

    // build the list of items with their positions
    props.groupSizes.forEach((groupSize, index) => {
      sizes.push({
        index,
        type: 'group',
        bottom: (sizes.at(-1)?.bottom ?? 0) + (props.groupHeaderHeights?.[index] ?? props.groupHeaderHeight),
        groupIndex: index,
      });
      for (let i = 0; i < groupSize; i++) {
        const itemIndex = props.groupSizes.reduce((acc, size, j) => acc + (j < index ? size : 0), 0) + i;
        sizes.push({
          index: itemIndex,
          type: 'item',
          bottom: (sizes.at(-1)?.bottom ?? 0) + props.itemHeight,
          groupIndex: index,
        });
      }
    });

    return sizes;
  }, [props.itemHeight, props.groupHeaderHeight, props.groupHeaderHeights, props.groupSizes]);

  const isEmptyList = !itemsPositions.some((item) => item.type === 'item');

  const totalHeight = itemsPositions.at(-1)?.bottom ?? 0;

  // Measured on resize rather than on every scroll event, which would force a layout each time
  const viewportHeight = useRef<number | null>(null);
  const computeVisibleItemsRange = useCallback(
    (scrollTop: number) => {
      viewportHeight.current ??= viewportElementRef.current?.getBoundingClientRect().height ?? global.innerHeight;
      // Subtract topPadding so range is computed in content-space coordinates (itemsPositions start from 0)
      const contentScrollTop = Math.max(0, scrollTop - (props.topPadding ?? 0));
      const firstVisibleItem = firstItemBelow(itemsPositions, contentScrollTop - props.overScan);
      // todo subtract item height from bottom
      const lastVisibleItem = firstItemBelow(
        itemsPositions,
        contentScrollTop + viewportHeight.current + props.overScan,
      );

      return [firstVisibleItem === itemsPositions.length ? -1 : firstVisibleItem, lastVisibleItem];
    },
    [itemsPositions, props.overScan, props.topPadding],
  );

  const [[rangeFrom, rangeTo], setItemsRange] = useState(() => computeVisibleItemsRange(0));

  useLayoutEffect(() => {
    const viewport = viewportElementRef.current;
    if (viewport) {
      // Keep the range out of the deps: re-running on every range change let an alternating range
      // (e.g. viewport height changing as rows mount) loop synchronously into React error #185
      const onScroll = () => {
        const newItemsRange = computeVisibleItemsRange(viewport.scrollTop ?? 0);
        setItemsRange((current) =>
          current[0] === newItemsRange[0] && current[1] === newItemsRange[1] ? current : newItemsRange,
        );
      };

      viewport.addEventListener('scroll', onScroll);
      // Layout is fresh in a ResizeObserver callback, so measuring there costs nothing extra
      const resizeObserver = new ResizeObserver(() => {
        viewportHeight.current = viewport.getBoundingClientRect().height;
        onScroll();
      });
      resizeObserver.observe(viewport);

      if (viewport.scrollTop > totalHeight) {
        viewport.scrollTo({ top: 0 });
      }

      onScroll(); // todo determine if this is needed?

      return () => {
        viewport.removeEventListener('scroll', onScroll);
        resizeObserver.disconnect();
      };
    }
  }, [computeVisibleItemsRange, totalHeight]);

  const itemsToRender = itemsPositions.slice(rangeFrom, rangeTo);

  // Every group and row sits at its own fixed place in the list, so rendering more or fewer of them as
  // the list scrolls never moves the ones on screen (which would count as a layout shift)
  const groupBounds = useMemo(() => {
    const bounds = new Map<number, { top: number; bottom: number }>();
    for (const item of itemsPositions) {
      const top =
        item.bottom -
        (item.type === 'group'
          ? (props.groupHeaderHeights?.[item.groupIndex] ?? props.groupHeaderHeight)
          : props.itemHeight);
      const current = bounds.get(item.groupIndex);
      bounds.set(item.groupIndex, { top: current?.top ?? top, bottom: item.bottom });
    }
    return bounds;
  }, [itemsPositions, props.groupHeaderHeight, props.groupHeaderHeights, props.itemHeight]);

  const groupsToRender = new Map<number, ItemPosition[]>();
  for (const item of itemsToRender) {
    groupsToRender.set(item.groupIndex, [...(groupsToRender.get(item.groupIndex) ?? []), item]);
  }

  // A jump made from code shows its rows in the same frame, rather than after the next scroll event
  const scrollViewportTo = (top: number, behavior?: ScrollToOptions['behavior']) => {
    const viewport = viewportElementRef.current;
    if (!viewport) return;
    viewport.scrollTo({ top, behavior });
    if (behavior !== 'smooth') {
      const newItemsRange = computeVisibleItemsRange(viewport.scrollTop);
      setItemsRange((current) =>
        current[0] === newItemsRange[0] && current[1] === newItemsRange[1] ? current : newItemsRange,
      );
    }
  };

  useImperativeHandle(props.ref, () => ({
    getItemPositionY: (index) =>
      (itemsPositions.find((item) => item.type === 'item' && item.index === index)?.bottom ?? -1) -
      props.itemHeight +
      (props.topPadding ?? 0),
    scrollTo: (pos: number) => {
      scrollViewportTo(pos);
    },
    scrollToIndex: async (index, behavior = 'auto', align = 'center') => {
      const item = itemsPositions.find((item) => item.type === 'item' && item.index === index);
      if (item) {
        const scrollPos =
          (props.itemHeight + (align === 'center' ? (viewportElementRef.current?.clientHeight ?? 0) : 0)) / 2;
        scrollViewportTo((props.topPadding ?? 0) + item.bottom - scrollPos, behavior);
      }
    },
    scrollToGroup: async (groupIndex, behavior = 'auto') => {
      const item = itemsPositions.find((item) => item.type === 'group' && item.index === groupIndex);
      if (item) {
        scrollViewportTo((props.topPadding ?? 0) + item.bottom - headerHeight(groupIndex), behavior);
      }
    },
  }));
  const { Header, EmptyPlaceholder } = props.components ?? {};
  const Footer = props.Footer;

  const forcedItemIndex = itemsPositions.findIndex(
    (item) => item.type === 'item' && item.index === props.forceRenderItem,
  );

  return (
    <div ref={viewportElementRef} className="h-full w-full overflow-auto overflow-x-hidden">
      <div
        className="relative box-border"
        style={{
          height: totalHeight + (props.topPadding ?? 0),
          paddingTop: props.topPadding ?? 0,
        }}>
        {Header && <Header context={props.context} />}
        {itemsPositions[forcedItemIndex] && !isBetween(forcedItemIndex, rangeFrom, rangeTo) && (
          <div
            // Keyed by its place, so a focused row elsewhere is a new element rather than one that moved
            key={`${props.contentKey ?? ''}-forced-${itemsPositions[forcedItemIndex].bottom}`}
            className="absolute inset-x-0"
            style={{ top: itemsPositions[forcedItemIndex].bottom - props.itemHeight + (props.topPadding ?? 0) }}>
            {props.itemContent(itemsPositions[forcedItemIndex].index, itemsPositions[forcedItemIndex].groupIndex, {
              'data-virtualized-bottom': itemsPositions[forcedItemIndex].bottom,
              'data-virtualized-index': itemsPositions[forcedItemIndex].index,
            })}
          </div>
        )}
        {[...groupsToRender].map(([groupIndex, items]) => {
          const { top, bottom } = groupBounds.get(groupIndex)!;
          return (
            // Spans the whole group, so observers of `data-virtualized-group` see where the group is
            <div
              key={`${props.contentKey ?? ''}-${groupIndex}`}
              data-virtualized-group={props.groupIds?.[groupIndex] ?? groupIndex}
              className="absolute inset-x-0"
              style={{ top: top + (props.topPadding ?? 0), height: bottom - top }}>
              {items.map(({ index, type, bottom }) => (
                <div
                  key={bottom}
                  className="absolute inset-x-0"
                  style={{ top: bottom - (type === 'group' ? headerHeight(groupIndex) : props.itemHeight) - top }}>
                  {type === 'group'
                    ? props.groupContent(index)
                    : props.itemContent(index, groupIndex, {
                        'data-virtualized-bottom': bottom,
                        'data-virtualized-index': index,
                      })}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {isEmptyList && EmptyPlaceholder && <EmptyPlaceholder context={props.context} />}
      {Footer && Footer}
    </div>
  );
}
