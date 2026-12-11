import formatMs from './format-ms';

describe('formatMs', () => {
  it('formats positive times', () => {
    expect(formatMs(65_432)).toBe('01:05.432');
  });

  it('formats negative times with a leading minus', () => {
    expect(formatMs(-1_250)).toBe('-00:01.250');
    expect(formatMs(-65_432)).toBe('-01:05.432');
  });

  it('formats zero without a sign', () => {
    expect(formatMs(-0.4)).toBe('00:00.000');
  });
});
