import { getLiveStanding } from '~/modules/leaderboard/live-standing';
import { BoardEntry, SongBoardResponse } from '~/modules/leaderboard/types';

const entry = (name: string, score: number): BoardEntry => ({
  name,
  country: null,
  score,
  artist: 'Artist',
  title: 'Title',
  songId: 'song',
  tolerance: 2,
  createdAt: 0,
});

const board = (
  entries: BoardEntry[],
  startPosition = 1,
  total = entries.length + startPosition - 1,
): SongBoardResponse => ({
  entries,
  total,
  startPosition,
  position: null,
});

const listed = [entry('Ann', 3000), entry('Bob', 2000), entry('Cid', 1000)];

describe('getLiveStanding', () => {
  it('places the score between its neighbours', () => {
    expect(getLiveStanding(board(listed), 2500)).toEqual({
      position: 2,
      above: listed[0],
      below: listed[1],
      outsideWindow: false,
    });
  });

  it('ranks a tie below the row already on the board', () => {
    const standing = getLiveStanding(board(listed), 2000);
    expect(standing.position).toBe(3);
    expect(standing.above?.name).toBe('Bob');
    expect(standing.below?.name).toBe('Cid');
  });

  it('starts at the bottom of the board', () => {
    expect(getLiveStanding(board(listed), 0)).toEqual({
      position: 4,
      above: listed[2],
      below: null,
      outsideWindow: false,
    });
  });

  it('tops a board it has fully overtaken', () => {
    expect(getLiveStanding(board(listed), 5000)).toEqual({
      position: 1,
      above: null,
      below: listed[0],
      outsideWindow: false,
    });
  });

  it('asks for a higher window once it overtakes the top of one that is not the board top', () => {
    const standing = getLiveStanding(board(listed, 41), 5000);
    expect(standing.position).toBe(41);
    expect(standing.above).toBeNull();
    expect(standing.outsideWindow).toBe(true);
  });

  it('asks for a lower window once it drops below the bottom of one that is not the board bottom', () => {
    const standing = getLiveStanding(board(listed, 1, 10), 500);
    expect(standing.position).toBe(4);
    expect(standing.below).toBeNull();
    expect(standing.outsideWindow).toBe(true);
  });
});
