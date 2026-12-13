import posthog from 'posthog-js';
import { useEffect, useState } from 'react';

import { useCoffeeLinksEnabled } from '~/modules/support/buy-me-a-coffee';
import { isEligibleForCoffeePrompt } from '~/routes/game/singing/post-game/coffee-prompt-eligibility';
import { useSongsPlayedEver } from '~/routes/game/singing/post-game/songs-played-today';

type Params = { completion: number | undefined; bestScore: number };

/**
 * Whether this post-game screen shows the coffee prompt. Once it appears it stays for the screen's
 * lifetime: the play count can arrive (and change) a moment after the screen opens.
 */
export function useCoffeePrompt({ completion, bestScore }: Params): boolean {
  const enabled = useCoffeeLinksEnabled();
  const songsSung = useSongsPlayedEver(true);
  // The count it appeared on; latched during render so a later recount can't hide it again
  const [shownAt, setShownAt] = useState<number | null>(null);

  if (
    enabled &&
    shownAt === null &&
    songsSung !== null &&
    isEligibleForCoffeePrompt({ songsSung, completion, bestScore })
  ) {
    setShownAt(songsSung);
  }

  useEffect(() => {
    if (shownAt === null) return;
    posthog.capture('coffeePromptShown', { songsSung: shownAt });
  }, [shownAt]);

  return shownAt !== null;
}
