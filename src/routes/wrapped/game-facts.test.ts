import { getFinishYear } from './game-facts';

describe('getFinishYear', () => {
  it('counts the years it takes to sing the songs that are left', () => {
    expect(getFinishYear(1000, 100)).toBe(2035);
    expect(getFinishYear(1001, 100)).toBe(2036);
  });

  it('is this year when there is nothing left to sing', () => {
    expect(getFinishYear(100, 100)).toBe(2026);
    expect(getFinishYear(100, 120)).toBe(2026);
  });
});
