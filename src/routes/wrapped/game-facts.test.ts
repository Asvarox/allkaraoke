import { catalogueFacts, getFinishYear } from './game-facts';

vi.mock('~/routes/landing-page/song-stats.json', () => ({
  default: { songs: 9000, additionsPerYear: { 2025: 1000, 2026: 3000, 2027: 400, 2028: 100 } },
}));

const sung = (uniqueSongs: number, uniqueSongsInGame = uniqueSongs) => ({ uniqueSongs, uniqueSongsInGame });

describe('catalogueFacts', () => {
  it('leaves out the songs added after the year', () => {
    expect(catalogueFacts).toEqual({ songs: 8500, added: 8500 - 5368 });
  });
});

describe('getFinishYear', () => {
  it('counts the years it takes to sing the songs that are left', () => {
    expect(getFinishYear(1000, sung(100))).toBe(2035);
    expect(getFinishYear(1001, sung(100))).toBe(2036);
  });

  it('is this year when there is nothing left to sing', () => {
    expect(getFinishYear(100, sung(100))).toBe(2026);
    expect(getFinishYear(100, sung(120))).toBe(2026);
  });

  it('counts removed songs towards the pace only', () => {
    expect(getFinishYear(1000, sung(100, 90))).toBe(2036);
    expect(getFinishYear(1000, sung(100, 0))).toBe(2036);
  });
});
