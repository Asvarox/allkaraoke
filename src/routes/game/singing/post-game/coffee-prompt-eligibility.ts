/** Two songs sung before this one, at any time, so it only reaches people who have played a while. */
export const COFFEE_PROMPT_MIN_SONGS_SUNG = 3;
export const COFFEE_PROMPT_MIN_COMPLETION = 0.8;
export const COFFEE_PROMPT_MIN_SCORE = 800_000;

interface Params {
  /** Every song ever sung on this device, this one included — `null` while unknown. */
  songsSung: number | null;
  /** How far into the song the run got, 0–1. */
  completion: number | undefined;
  /** The highest score among the players of this run. */
  bestScore: number;
}

/** Whether the post-game screen should ask for a coffee: only after a song that was sung through and went well. */
export function isEligibleForCoffeePrompt({ songsSung, completion, bestScore }: Params) {
  if (songsSung === null || songsSung < COFFEE_PROMPT_MIN_SONGS_SUNG) return false;
  if (completion === undefined || completion < COFFEE_PROMPT_MIN_COMPLETION) return false;
  return bestScore >= COFFEE_PROMPT_MIN_SCORE;
}
