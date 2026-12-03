import clsx from 'clsx';
import { ReactNode } from 'react';

import { Menu } from '~/modules/elements/akui/menu';
import Box from '~/modules/elements/akui/primitives/box';
import { ScrollableColumn } from '~/modules/elements/akui/scrollable-container';
import { Skeleton } from '~/modules/elements/akui/skeleton';

/**
 * Roughly five rows. Every board is this tall and the rest of its rows scroll — a fixed height keeps
 * the post-game step, which has the least room of the three screens, from pushing its own button off
 * the bottom.
 */
const LIST_HEIGHT = 'h-[15rem]';

/** Skeletons to draw while loading — one screenful of them. */
const LOADING_ROWS = 5;

/** A row's height: the score column's two lines (24px + 18px) plus its `py-2`. In rem so it scales
 * with the TV's 32px root as the rows do. */
const ROW_HEIGHT = 'h-[3.625rem]';

interface Props {
  /** Left out where something around the board already names it — a tab, say. */
  title?: string;
  /** What the board covers — the heading has no room to say it. */
  subtitle?: ReactNode;
  /** Switches between boards, under the title where the subtitle would go. */
  tabs?: ReactNode;
  /** Controls beside the title that change what the board lists, e.g. the song preview's difficulty tabs. */
  actions?: ReactNode;
  /** A line pinned under the list, outside its scroll — e.g. the player's own best, wherever the list is. */
  footer?: ReactNode;
  children: ReactNode;
  isLoading?: boolean;
  /** Skeleton rows while loading — more for a list taller than {@link LIST_HEIGHT}. */
  loadingRows?: number;
  error?: unknown;
  /** Shown in place of the rows when the board has none. */
  emptyMessage?: string;
  isEmpty?: boolean;
  className?: string;
  /**
   * Classes for the scrolling list, for a caller that owns its own height — the main menu's rail is
   * as tall as the screen, and {@link LIST_HEIGHT} would leave it stopping a long way short.
   */
  listClassName?: string;
  'data-test'?: string;
}

/**
 * The surface every board sits on: a titled panel with a scrolling list of {@link ScoreboardRow}s.
 * All three use it — the local high scores and the song's global board on the post-game screen, and
 * the global board on the main menu — so a board looks like a board wherever it turns up.
 *
 * Loading, failed and empty are its states too, not each caller's: every board reaches them, and
 * three copies of the same skeleton is three places to forget.
 *
 * `Box` centres its children; this stacks them full width and top-aligned instead, and spells out
 * its own surface — `Box`'s translucent fill is invisible against these screens, and the border is what
 * reads as an edge.
 */
function ScoreboardPanel({
  title,
  subtitle,
  tabs,
  actions,
  footer,
  children,
  isLoading,
  loadingRows = LOADING_ROWS,
  error,
  emptyMessage,
  isEmpty,
  className,
  listClassName,
  'data-test': dataTest,
}: Props) {
  const header = title && <Menu.Header as="h2">{title}</Menu.Header>;

  return (
    <Box
      // Padding and every width rule are the caller's: Tailwind classes of the same property do not
      // merge here, so anything a caller might need to override cannot be in the base
      className={clsx('w-full items-stretch justify-start gap-1.5', className)}
      data-test={dataTest}>
      {actions ? (
        // Wraps rather than squeezing the controls once the title leaves them no room beside it
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          {header}
          {actions}
        </div>
      ) : (
        header
      )}
      {tabs}
      {subtitle && <Menu.HelpText className="text-left">{subtitle}</Menu.HelpText>}
      {/* The same fade-and-arrow treatment the song group rows use, turned on its side: whichever
          edge cuts a row off fades it and points that way, so a half-drawn row reads as more rows
          rather than as one that failed to draw. A board whose rows all fit shows neither. */}
      <ScrollableColumn className={clsx(LIST_HEIGHT, listClassName)} contentClassName="gap-1">
        {isLoading &&
          Array.from({ length: loadingRows }, (_, index) => (
            <Skeleton
              key={index}
              className={clsx(ROW_HEIGHT, 'w-full shrink-0 rounded-xl')}
              data-test="scoreboard-skeleton"
            />
          ))}
        {!isLoading && !!error && <Menu.HelpText data-test="scoreboard-error">Failed to load results</Menu.HelpText>}
        {!isLoading && !error && isEmpty && <Menu.HelpText data-test="scoreboard-empty">{emptyMessage}</Menu.HelpText>}
        {!isLoading && !error && children}
      </ScrollableColumn>
      {footer}
    </Box>
  );
}

export default ScoreboardPanel;
