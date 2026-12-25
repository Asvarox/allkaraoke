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
