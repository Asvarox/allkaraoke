import { describe, expect, it, vi } from 'vitest';

import { PlayerRef } from '~/routes/game/singing/player';

import seekPrecisely, { cancelPendingSeek } from './seek-precisely';

vi.mock('~/modules/utils/sleep', () => ({ default: () => Promise.resolve() }));

// Simulates YouTube: an unbuffered seek lands on an earlier keyframe, a buffered one is exact
const createPlayer = (keyframeOffset: number, reportsTargetFirst = false) => {
  let time = 0;
  let buffered = false;
  let pendingLanding: number | null = null;
  const seekTo = vi.fn((target: number) => {
    const landing = buffered ? target : target - keyframeOffset;
    if (reportsTargetFirst) {
      time = target;
      pendingLanding = landing;
    } else {
      time = landing;
    }
  });
  const player = {
    seekTo,
    play: vi.fn(),
    pause: vi.fn(),
    setPlaybackSpeed: vi.fn(),
    getDuration: () => 0,
    getCurrentTime: async () => {
      const current = time;
      time = (pendingLanding ?? time) + 0.1;
      pendingLanding = null;
      buffered = true;
      return current * 1000;
    },
  } satisfies PlayerRef;

  return { player, seekTo };
};

describe('seekPrecisely', () => {
  it('re-seeks when the player lands on an earlier keyframe', async () => {
    const { player, seekTo } = createPlayer(1.5);

    await seekPrecisely(player, 30);

    expect(seekTo).toHaveBeenCalledTimes(2);
    expect(seekTo).toHaveBeenLastCalledWith(30);
    expect(await player.getCurrentTime()).toBeGreaterThanOrEqual(29.8 * 1000);
  });

  it('seeks once when the player lands on target', async () => {
    const { player, seekTo } = createPlayer(0);

    await seekPrecisely(player, 30);

    expect(seekTo).toHaveBeenCalledTimes(1);
  });

  it('re-seeks when the player first reports the target, then falls back to an earlier keyframe', async () => {
    const { player, seekTo } = createPlayer(1.5, true);

    await seekPrecisely(player, 30);

    expect(seekTo).toHaveBeenCalledTimes(2);
    expect(await player.getCurrentTime()).toBeGreaterThanOrEqual(29.8 * 1000);
  });

  it('stops when a newer seek supersedes it', async () => {
    const { player, seekTo } = createPlayer(1.5);

    const first = seekPrecisely(player, 30);
    const second = seekPrecisely(player, 60);
    await Promise.all([first, second]);

    expect(seekTo.mock.calls.filter(([target]) => target === 30)).toHaveLength(1);
    expect(seekTo).toHaveBeenLastCalledWith(60);
  });

  it('stops when a direct seek cancels it', async () => {
    const { player, seekTo } = createPlayer(1.5);

    const pending = seekPrecisely(player, 30);
    cancelPendingSeek();
    await pending;

    expect(seekTo).toHaveBeenCalledTimes(1);
  });
});
