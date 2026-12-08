import { AnimatePresence, motion, Variants } from 'motion/react';
import { ReactNode, useState } from 'react';
import CountUp from 'react-countup';

import Box from '~/modules/elements/akui/primitives/box';
import { formatScore } from '~/modules/online/format-score';

export interface LiveScoreboardRow {
  /** Stable across re-ranks, so the layout animation can move a row instead of swapping its contents. */
  id: string;
  position: number;
  /** Who the row is: the singer's colour dot online, a flag on the song's leaderboard. */
  marker: ReactNode;
  name: string;
  score: number;
  /** The singer at this screen — their score comes from their own game and is not eased. */
  isSelf: boolean;
  'data-test'?: string;
}

interface Props {
  rows: LiveScoreboardRow[];
  'data-test'?: string;
}

/** Eases score changes, but starts where the row arrived: a board row that comes into view mid-song
 * should not count up from zero. */
function EasedScore({ score }: { score: number }) {
  const [start] = useState(score);
  return <CountUp start={start} end={score} duration={0.7} preserveValue formattingFn={formatScore} />;
}

const ROW_TRANSITION = { duration: 0.3, ease: 'easeInOut' } as const;

/**
 * `direction` is which way the singer just moved: 1 up the board, -1 down. Climbing, the next row
 * above slides in from the top and the row that dropped out of view slides away at the bottom.
 */
const rowVariants: Variants = {
  enter: (direction: number) => ({ opacity: 0, y: direction >= 0 ? '-100%' : '100%' }),
  shown: { opacity: 1, y: 0 },
  exit: (direction: number) => ({ opacity: 0, y: direction >= 0 ? '100%' : '-100%' }),
};

/** Which way the singer's own row last moved, 1 up the board and -1 down. Tracked in state rather
 * than a ref, so it is settled in the same render that swaps the rows. */
const useClimbDirection = (position: number | undefined) => {
  const [previous, setPrevious] = useState(position);
  const [direction, setDirection] = useState(1);
  if (position !== previous) {
    setPrevious(position);
    if (position !== undefined && previous !== undefined) setDirection(position < previous ? 1 : -1);
  }
  return direction;
};

/** The compact standings box in the top-right corner of the singing screen, shared by the online room
 * and a solo run ranked against the song's leaderboard. Other rows' scores ease with CountUp; rows
 * that stay re-order with a layout animation, and rows that come and go slide in and out. */
function LiveScoreboard({ rows, 'data-test': dataTest }: Props) {
  const direction = useClimbDirection(rows.find((row) => row.isSelf)?.position);

  if (!rows.length) return null;

  return (
    <Box
      className="z-hud pointer-events-none fixed top-24 right-4 w-72 items-stretch gap-1 rounded-lg p-3"
      data-test={dataTest}>
      {/* Clipped, so a row slides in and out of the box rather than over the screen. `popLayout` takes
          a leaving row out of the flow at once, so the rest move to their new places while it slides away */}
      <div className="relative flex flex-col items-stretch gap-1 overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          {rows.map((row) => (
            <motion.div
              layout
              key={row.id}
              custom={direction}
              variants={rowVariants}
              initial="enter"
              animate="shown"
              exit="exit"
              transition={ROW_TRANSITION}
              className={`typography text-md flex items-center gap-2 ${row.isSelf ? 'font-bold' : ''}`}
              data-test={row['data-test']}
              data-self={row.isSelf || undefined}>
              <span className="min-w-6 text-right tabular-nums">{row.position}.</span>
              {row.marker}
              <span className="ph-no-capture min-w-0 flex-1 truncate">{row.name}</span>
              <span className="text-active shrink-0 pl-3" data-test="live-scoreboard-score">
                {row.isSelf ? (
                  // Not eased: it already updates continuously, and a count-up would chase it from
                  // most of a second behind
                  formatScore(row.score)
                ) : (
                  <EasedScore score={row.score} />
                )}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Box>
  );
}

export default LiveScoreboard;
