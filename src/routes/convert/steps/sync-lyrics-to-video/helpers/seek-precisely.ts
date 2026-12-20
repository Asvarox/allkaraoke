import { seconds } from '~/interfaces';
import sleep from '~/modules/utils/sleep';
import { PlayerRef } from '~/routes/game/singing/player';

// How far before a section's first note the video starts (at 1x speed)
export const SECTION_LEAD_IN: seconds = 0.5;

const TOLERANCE: seconds = 0.2;
const POLL_INTERVAL_MS = 100;
const MAX_POLLS = 50;
const MAX_RESEEKS = 3;

// Bumped on every seek, so an older seek's re-seek loop stops instead of fighting the new one
let latestSeekId = 0;

// Call before a direct seek, so a pending correction can't jump back to an older target
export const cancelPendingSeek = () => {
  latestSeekId++;
};

/**
 * YouTube seeks to the closest keyframe before the target (often 1-2s early) unless that part is already buffered.
 * Right after seeking it may still report the requested time, so the landing spot is only trusted once playback
 * advances from it. If it advances from too early (the segment is buffered by then), seek again to the exact time.
 */
export default async function seekPrecisely(player: PlayerRef, target: seconds) {
  const seekId = ++latestSeekId;
  player.seekTo(target);
  player.play();

  let reseeksLeft = MAX_RESEEKS;
  let previousTime: seconds | null = null;

  for (let poll = 0; poll < MAX_POLLS; poll++) {
    await sleep(POLL_INTERVAL_MS);
    if (seekId !== latestSeekId) return;

    const currentTime = (await player.getCurrentTime()) / 1000;
    const isAdvancing = previousTime !== null && currentTime > previousTime;
    previousTime = currentTime;

    if (!isAdvancing) continue;
    if (currentTime >= target - TOLERANCE || reseeksLeft === 0) return;

    reseeksLeft--;
    previousTime = null;
    player.seekTo(target);
  }
}
