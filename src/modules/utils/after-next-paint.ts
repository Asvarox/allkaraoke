import { startTransition } from 'react';

/** Resolves after the browser has painted the next frame, so work started then doesn't hold up that paint (and INP). */
export default function afterNextPaint() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

/** Runs a heavy state update (one that swaps a screen or opens a dialog) after the input that caused it has painted. */
export function deferUpdate(update: () => void) {
  void afterNextPaint().then(() => startTransition(update));
}
