/**
 * Characters that render as nothing on the board: whitespace, separators, control and format
 * characters (zero-width spaces, joiners, BOM), lone combining marks, and the blank "letters" that
 * `trim()` and `\s` do not catch (Hangul fillers, Braille blank, Mongolian vowel separator).
 */
const INVISIBLE_CHARACTERS = /[\s\p{Z}\p{Cc}\p{Cf}\p{M}\u115F\u1160\u3164\uFFA0\u2800\u180E]/gu;

export const MIN_VISIBLE_NAME_LENGTH = 2;

/** Whether the name has at least two characters a reader of the board would actually see. */
export const isValidLeaderboardName = (name: unknown): name is string =>
  typeof name === 'string' && [...name.replace(INVISIBLE_CHARACTERS, '')].length >= MIN_VISIBLE_NAME_LENGTH;
