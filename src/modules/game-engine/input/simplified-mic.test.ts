import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SimplifiedMic from '~/modules/game-engine/input/simplified-mic';
import userMediaService from '~/modules/user-media/user-media-service';

vi.mock('posthog-js', () => ({ default: { captureException: vi.fn() } }));

const createStream = () => {
  const track = { stop: vi.fn() };
  return { track, stream: { getTracks: () => [track] } as unknown as MediaStream };
};

describe('SimplifiedMic', () => {
  beforeEach(() => {
    // Audio processing isn't available in happy-dom - only the stream handling is under test
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => {
        throw new Error('no audio');
      }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await SimplifiedMic.stopMonitoring();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('releases a stream granted only after monitoring was stopped', async () => {
    const { stream, track } = createStream();
    let grant: (stream: MediaStream) => void = () => undefined;
    vi.spyOn(userMediaService, 'getUserMedia').mockReturnValue(new Promise((resolve) => (grant = resolve)));

    const starting = SimplifiedMic.startMonitoring();
    await SimplifiedMic.stopMonitoring();
    grant(stream);
    await starting;

    expect(track.stop).toHaveBeenCalled();
  });

  it('keeps the stream of the start that overtook a stopped one', async () => {
    const first = createStream();
    const second = createStream();
    let grantFirst: (stream: MediaStream) => void = () => undefined;
    vi.spyOn(userMediaService, 'getUserMedia')
      .mockReturnValueOnce(new Promise((resolve) => (grantFirst = resolve)))
      .mockResolvedValueOnce(second.stream);

    const startingFirst = SimplifiedMic.startMonitoring();
    await SimplifiedMic.stopMonitoring();
    await SimplifiedMic.startMonitoring();
    grantFirst(first.stream);
    await startingFirst;

    expect(first.track.stop).toHaveBeenCalled();
    expect(second.track.stop).not.toHaveBeenCalled();
  });
});
