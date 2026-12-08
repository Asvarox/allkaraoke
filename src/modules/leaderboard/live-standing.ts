import { BoardEntry, SongBoardResponse } from '~/modules/leaderboard/types';

export interface LiveStanding {
  /** 1-based rank the score would take, ties losing to the rows already there — the Worker's rule. */
  position: number;
  /** The row right above the score, null at the top or when the window does not reach that far up. */
  above: BoardEntry | null;
  /** The row right below, null at the bottom of the board. */
  below: BoardEntry | null;
  /** The score has left the window — past its top, or below its bottom — while the board goes on
   * beyond it. Fetch a window around the score to see its neighbours. */
  outsideWindow: boolean;
}

/** Where a score that is still being sung stands within a window of the song's board. A sung score
 * only climbs, so one window lasts until it overtakes the window's top row. */
export function getLiveStanding(board: SongBoardResponse, score: number): LiveStanding {
  const firstBelow = board.entries.findIndex((entry) => entry.score < score);
  const index = firstBelow === -1 ? board.entries.length : firstBelow;

  return {
    position: board.startPosition + index,
    above: board.entries[index - 1] ?? null,
    below: board.entries[index] ?? null,
    outsideWindow:
      (index === 0 && board.startPosition > 1) ||
      (index === board.entries.length && board.startPosition + board.entries.length - 1 < board.total),
  };
}
