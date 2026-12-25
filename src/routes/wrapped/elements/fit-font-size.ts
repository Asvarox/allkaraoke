/** Widest a character of the game's bold font gets on average, as a share of the font size */
const CHARACTER_WIDTH = 0.6;
const LINE_HEIGHT = 1.15;
const MAX_LINES = 3;

interface Options {
  /** The height the text may take, as a CSS length */
  height?: string;
  /** Sizes a shorter text as if it was this long, so the cards of a row get the same size */
  minLength?: number;
}

/**
 * The font size at which the text fills its card, which has to be a size container (`[container-type:size]`).
 * A long text gets as many lines as make it the biggest.
 */
export default function fitFontSize(text: string, { height = '60cqh', minLength = 0 }: Options = {}) {
  const words = text.split(/\s+/);
  const sizes = Array.from({ length: Math.min(MAX_LINES, words.length) }, (_, index) => {
    const lines = index + 1;
    const length = Math.max(narrowestLine(words, lines), minLength);
    const byWidth = 100 / (length * CHARACTER_WIDTH);
    return `min(${byWidth.toFixed(2)}cqw, (${height}) / ${(lines * LINE_HEIGHT).toFixed(2)})`;
  });

  return `max(1rem, ${sizes.join(', ')})`;
}

/** How long the longest line has to be for the words to take no more than the given number of lines */
function narrowestLine(words: string[], maxLines: number) {
  const longestWord = Math.max(...words.map((word) => word.length));
  for (let limit = longestWord; ; limit++) {
    let lines = 1;
    let current = 0;
    for (const { length } of words) {
      if (current > 0 && current + 1 + length > limit) {
        lines++;
        current = length;
      } else {
        current += (current > 0 ? 1 : 0) + length;
      }
    }
    if (lines <= maxLines) return limit;
  }
}
