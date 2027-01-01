import { afterEach, describe, expect, it, vi } from 'vitest';

import userMediaService from '~/modules/user-media/user-media-service';

import { MicInput } from './mic-input';

describe('MicInput', () => {
  afterEach(() => vi.restoreAllMocks());

  it('requires the selected microphone, so the browser cannot open its preferred one', async () => {
    const getUserMedia = vi.spyOn(userMediaService, 'getUserMedia').mockRejectedValue(new Error('no microphone'));
    vi.spyOn(console, 'warn').mockReturnValue();

    await new MicInput().startMonitoring('singstar');

    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { deviceId: { exact: 'singstar' }, echoCancellation: false },
      video: false,
    });
  });
});
