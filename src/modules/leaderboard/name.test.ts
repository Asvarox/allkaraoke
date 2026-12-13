import { describe, expect, it } from 'vitest';

import { isValidLeaderboardName } from '~/modules/leaderboard/name';

describe('isValidLeaderboardName', () => {
  it.each([
    ['nothing', ''],
    ['only spaces', '   '],
    ['only a Hangul filler', '\u3164'],
    ['only halfwidth Hangul fillers', '\uFFA0\uFFA0'],
    ['only Hangul choseong/jungseong fillers', '\u115F\u1160'],
    ['only zero-width characters', '\u200B\u200C\u200D\u2060\uFEFF'],
    ['only a Braille blank', '\u2800'],
    ['only ideographic and no-break spaces', '\u3000\u00A0'],
    ['only lone combining marks', '\u0301\u034F'],
    ['a single letter', 'A'],
    ['a single letter padded with invisible characters', ' A\u3164\u200B'],
    ['a single emoji', '🎤'],
  ])('rejects a name of %s', (_, name) => {
    expect(isValidLeaderboardName(name)).toBe(false);
  });

  it.each(['Ola', ' Jo ', 'ㅋㅋ', '김철수', 'José', '🎤🎤'])('accepts %s', (name) => {
    expect(isValidLeaderboardName(name)).toBe(true);
  });

  it('rejects non-strings', () => {
    expect(isValidLeaderboardName(null)).toBe(false);
    expect(isValidLeaderboardName(42)).toBe(false);
  });
});
