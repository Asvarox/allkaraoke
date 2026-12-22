import { chunk } from 'es-toolkit';
import {
  ComponentType,
  CSSProperties,
  ForwardedRef,
  Fragment,
  PropsWithChildren,
  ReactNode,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';

import isE2E from '~/modules/utils/is-e2-e';
import {
  Components,
  CustomVirtualization,
  CustomVirtualizedListMethods,
} from '~/routes/sing-a-song/song-selection/components/custom-virtualization';
import { SongGroup } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';
import { getSongIdWithNew } from '~/routes/sing-a-song/song-selection/utils/get-song-id-with-new';

export interface VirtualizedListMethods {
  getSongPosition: (songId: string) => { y: number } | undefined;
  scrollToSongInGroup: (songId: string, behavior?: ScrollToOptions['behavior']) => Promise<void>;
  scrollToGroup: (group: string) => void;
}

interface Props<T> {
  components: Components<T>;
  context: T;
  groups: SongGroup[];
  /** Placeholder for item in a row (in case the row is not fully occupied) */
  placeholder?: ReactNode;
  renderGroup: (group: SongGroup) => ReactNode;
  renderItem: (item: SongGroup['songs'][number], group: SongGroup, props?: { style: CSSProperties }) => ReactNode;
  /** Renders the tile a group with `moreTileId` ends with */
  renderMoreTile?: (group: SongGroup) => ReactNode;
  ListRowWrapper: ComponentType<PropsWithChildren<{ group?: SongGroup; isLastRow?: boolean }>>;
  GroupRowWrapper: ComponentType<PropsWithChildren<{ group?: SongGroup; style?: CSSProperties }>>;
  perRow: number;
  itemHeight: number;
  groupHeight: number;
  /** A group's header height, when it differs from `groupHeight` */
  getGroupHeight?: (group: SongGroup) => number;
  focusedSong: string;
  Footer: ReactNode;
  topPadding?: number;
  contentKey?: string;
  ref?: ForwardedRef<VirtualizedListMethods>;
}

const MORE_TILE = Symbol('more-tile');
type ListItem = SongGroup['songs'][number] | typeof MORE_TILE;

export function VirtualizedList<T>({ ref, ...props }: Props<T>) {
  const virtuoso = useRef<CustomVirtualizedListMethods>(null);

  const groupedRows = useMemo(() => {
    return props.groups.map((group) => {
      return {
        group,
        rows: chunk<ListItem>(group.moreTileId ? [...group.songs, MORE_TILE] : group.songs, props.perRow),
      };
    });
  }, [props.groups, props.perRow]);

  const groupSizes = useMemo(() => groupedRows.map(({ rows }) => rows.length), [groupedRows]);
  const { getGroupHeight } = props;
  const groupHeaderHeights = useMemo(
    () => (getGroupHeight ? props.groups.map(getGroupHeight) : undefined),
    [props.groups, getGroupHeight],
  );
  // Groups split into segments share their letter's name: observers see them as that letter's group
  const groupIds = useMemo(() => {
    const ids: number[] = [];
    props.groups.forEach((group, index) => {
      ids.push(index > 0 && props.groups[index - 1].name === group.name ? ids[index - 1] : (ids.at(-1) ?? -1) + 1);
    });
    return ids;
  }, [props.groups]);
  const flatRows = useMemo(() => groupedRows.flatMap(({ rows }) => rows), [groupedRows]);
  const groupLastRows = useMemo(() => {
    const lastRows: number[] = [];
    for (const { rows } of groupedRows) lastRows.push((lastRows.at(-1) ?? -1) + rows.length);
    return lastRows;
  }, [groupedRows]);

  const { ListRowWrapper, GroupRowWrapper } = props;

  // Looked up on every focus move, so the row of each song is indexed once per list
  const songRows = useMemo(() => {
    const rows = new Map<string, number>();
    let rowsBefore = 0;
    groupedRows.forEach(({ group, rows: groupRows }) => {
      group.songs.forEach((song, songIndex) => {
        const songId = getSongIdWithNew(song, group);
        if (!rows.has(songId)) rows.set(songId, rowsBefore + Math.floor(songIndex / props.perRow));
      });
      if (group.moreTileId) rows.set(group.moreTileId, rowsBefore + Math.floor(group.songs.length / props.perRow));
      rowsBefore += groupRows.length;
    });
    return rows;
  }, [groupedRows, props.perRow]);

  const getSongRow = (songId: string) => songRows.get(songId);

  useImperativeHandle(ref, () => {
    return {
      getSongPosition: (songId) => {
        const rowsToScroll = getSongRow(songId);
        if (rowsToScroll === undefined) {
          return;
        }

        const y = virtuoso.current?.getItemPositionY(rowsToScroll) ?? -1;

        return { y };
      },
      scrollToGroup: (group: string) => {
        const groupIndex = props.groups.findIndex((g) => g.name === group);

        if (groupIndex === -1) {
          return;
        }
        virtuoso.current?.scrollToGroup(groupIndex, 'smooth');
      },
      scrollToSongInGroup: async (songId, behavior = 'smooth') => {
        const songRowIndex = getSongRow(songId);
        if (songRowIndex !== undefined) {
          virtuoso.current?.scrollToIndex(songRowIndex, isE2E() ? 'instant' : behavior);
        }
      },
    };
  });

  return (
    <>
      <CustomVirtualization
        Footer={props.Footer}
        forceRenderItem={getSongRow(props.focusedSong) ?? -1}
        overScan={props.itemHeight * 2}
        itemHeight={props.itemHeight}
        groupHeaderHeight={props.groupHeight}
        groupHeaderHeights={groupHeaderHeights}
        groupIds={groupIds}
        components={props.components}
        context={props.context}
        topPadding={props.topPadding}
        contentKey={props.contentKey}
        groupContent={(index, groupProps) => (
          <GroupRowWrapper group={groupedRows[index].group} {...groupProps}>
            {props.renderGroup(groupedRows[index].group)}
          </GroupRowWrapper>
        )}
        ref={virtuoso}
        groupSizes={groupSizes}
        itemContent={(index, groupIndex, itemProps) => (
          <ListRowWrapper
            data-is-new={groupedRows[groupIndex].group.isNew}
            group={groupedRows[groupIndex].group}
            isLastRow={index === groupLastRows[groupIndex]}
            {...itemProps}>
            {flatRows[index].map((item) =>
              item === MORE_TILE
                ? props.renderMoreTile?.(groupedRows[groupIndex].group)
                : props.renderItem(item, groupedRows[groupIndex].group),
            )}
            {props.placeholder &&
              flatRows[index].length < props.perRow &&
              new Array(props.perRow - flatRows[index].length)
                .fill(null)
                .map((_, i) => <Fragment key={i}>{props.placeholder}</Fragment>)}
          </ListRowWrapper>
        )}
      />
    </>
  );
}
