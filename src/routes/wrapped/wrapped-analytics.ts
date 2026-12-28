import posthog from 'posthog-js';

interface Watch {
  songsSung: number;
  /** Started over from the summary */
  rewatch: boolean;
  startedAt: number;
}

// Joins wrappedStarted with its wrappedFinished
let currentWatch: Watch | null = null;

export const trackWrappedStarted = (songsSung: number, { rewatch = false } = {}) => {
  currentWatch = { songsSung, rewatch, startedAt: Date.now() };
  posthog.capture('wrappedStarted', { songsSung, rewatch });
};

/** Sent once per start, so going back from the summary and returning to it isn't another finish */
export const trackWrappedFinished = () => {
  if (!currentWatch) return;
  const { songsSung, rewatch, startedAt } = currentWatch;
  currentWatch = null;
  // The time tells watching it all apart from skipping to the end
  posthog.capture('wrappedFinished', { songsSung, rewatch, seconds: Math.round((Date.now() - startedAt) / 1000) });
};

/** The menu's one-time prompt about Wrapped showed */
export const trackWrappedPromptShown = (songsSung: number) => posthog.capture('wrappedPromptShown', { songsSung });

/** What the player did with it. A shown prompt with no answer is one they left the page from */
export const trackWrappedPromptAnswered = (songsSung: number, answer: 'opened' | 'dismissed') =>
  posthog.capture('wrappedPromptAnswered', { songsSung, answer });
