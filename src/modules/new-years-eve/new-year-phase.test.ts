import getNewYearPhase, { formatTimeLeft } from '~/modules/new-years-eve/new-year-phase';

const HOUR = 60 * 60 * 1000;

describe('getNewYearPhase', () => {
  it('should show nothing until 6 hours before midnight', () => {
    expect(getNewYearPhase(new Date(2026, 11, 31, 17, 59, 59, 999))).toBeNull();
    expect(getNewYearPhase(new Date(2026, 6, 1))).toBeNull();
  });

  it('should count down to the next year from 6 hours before midnight', () => {
    expect(getNewYearPhase(new Date(2026, 11, 31, 18))).toEqual({ type: 'countdown', msLeft: 6 * HOUR, year: 2027 });
    expect(getNewYearPhase(new Date(2026, 11, 31, 23, 59, 59, 999))).toEqual({
      type: 'countdown',
      msLeft: 1,
      year: 2027,
    });
  });

  it('should celebrate from midnight until 6 in the morning', () => {
    expect(getNewYearPhase(new Date(2027, 0, 1))).toEqual({ type: 'celebration', msSince: 0, year: 2027 });
    expect(getNewYearPhase(new Date(2027, 0, 1, 5, 59, 59))).toMatchObject({ type: 'celebration', year: 2027 });
    expect(getNewYearPhase(new Date(2027, 0, 1, 6))).toBeNull();
  });
});

describe('formatTimeLeft', () => {
  it.each([
    [6 * HOUR, '6:00:00'],
    [HOUR + 61_000, '1:01:01'],
    [HOUR - 1000, '59:59'],
    [11_000, '0:11'],
    [10_000, '10'],
    [1, '1'],
    [0, '0'],
  ])('should format %i ms as %s', (ms, expected) => {
    expect(formatTimeLeft(ms)).toBe(expected);
  });
});
