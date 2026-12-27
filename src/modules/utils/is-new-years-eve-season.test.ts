import isNewYearsEveSeason from '~/modules/utils/is-new-years-eve-season';

describe('isNewYearsEveSeason', () => {
  it.each([
    [new Date(2026, 11, 25, 23, 59), false],
    [new Date(2026, 11, 26), true],
    [new Date(2026, 11, 31, 23, 59), true],
    [new Date(2027, 0, 1, 23, 59), true],
    [new Date(2027, 0, 2), false],
    [new Date(2027, 5, 30), false],
  ])('should tell if %s is in the season: %s', (date, expected) => {
    expect(isNewYearsEveSeason(date)).toBe(expected);
  });
});
