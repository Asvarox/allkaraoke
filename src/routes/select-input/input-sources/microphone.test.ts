import { afterEach, describe, expect, it, vi } from 'vitest';

import userMediaService from '~/modules/user-media/user-media-service';

import { MicrophoneInputSource } from './microphone';

const LABEL = 'Microphone (2- USBMIC Serial# 000000000 ) (1415:0000)';
const device = (deviceId: string, label: string) => ({ kind: 'audioinput', deviceId, label }) as MediaDeviceInfo;

describe('MicrophoneInputSource', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prefers only the SingStar device itself when it is also the system default', async () => {
    vi.spyOn(userMediaService, 'getUserMedia').mockResolvedValue({
      getAudioTracks: () => [{ getSettings: () => ({ channelCount: 2 }) }],
    } as unknown as MediaStream);
    vi.spyOn(userMediaService, 'enumerateDevices').mockResolvedValue([
      device('default', `Default - ${LABEL}`),
      device('communications', `Communications - ${LABEL}`),
      device('singstar', LABEL),
    ]);

    const preferred = (await MicrophoneInputSource.getInputs()).filter((input) => input.preferred !== undefined);

    expect(preferred.map(({ deviceId, channel, preferred }) => [deviceId, channel, preferred])).toEqual([
      ['singstar', 0, 0],
      ['singstar', 1, 1],
    ]);
  });
});
