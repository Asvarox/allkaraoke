import posthog from 'posthog-js';

import InputInterface from '~/modules/game-engine/input/interface';
import AubioStrategy from '~/modules/game-engine/input/mic-strategies/aubio';
import events from '~/modules/game-events/game-events';
import userMediaService from '~/modules/user-media/user-media-service';
import Listener from '~/modules/utils/listener';

class SimplifiedMic extends Listener<[number, number]> implements InputInterface {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;

  private interval: ReturnType<typeof setInterval> | null = null;

  private frequencies: [number, number] = [0, 0];
  private volumes: [number, number] = [0, 0];

  private startedMonitoring = false;
  /** Counts starts, so a start that is overtaken by a stop can tell once its stream arrives */
  private run = 0;

  public startMonitoring = async () => {
    if (this.startedMonitoring) return;
    this.startedMonitoring = true;

    const run = ++this.run;
    try {
      const stream = await userMediaService.getUserMedia({
        audio: {
          // echoCancellation is turned on because without it there is silence from the mic
          // every other second (possibly some kind of Chrome Mobile bug)
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      });
      // Stopped (and maybe started again) while the permission prompt was up - this stream is nobody's
      if (run !== this.run) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      try {
        this.context = new AudioContext({
          sampleRate: 44100,
        });

        const source = this.context.createMediaStreamSource(this.stream);

        const analyserCh0 = this.context.createAnalyser();
        analyserCh0.fftSize = 2048;
        analyserCh0.minDecibels = -100;
        source.connect(analyserCh0);

        const strategy = new AubioStrategy();
        await strategy.init(this.context, analyserCh0.fftSize);
        if (run !== this.run) return;

        this.interval = setInterval(async () => {
          const dataCh0 = new Float32Array(analyserCh0.fftSize);

          analyserCh0.getFloatTimeDomainData(dataCh0);
          const freq = await strategy.getFrequency(dataCh0);
          const volume = this.calculateVolume(dataCh0);

          this.frequencies = [freq, freq];

          this.volumes = [volume, volume];

          this.onUpdate(freq, volume);
        }, this.context.sampleRate / analyserCh0.fftSize);

        events.micMonitoringStarted.dispatch();
      } catch (e) {
        console.error(e);
        posthog.captureException(e);
      }
    } catch (e) {
      if (!(e instanceof Error) || e.name !== 'NotAllowedError') {
        posthog.captureException(e, { message: 'SimplifiedMic.startMonitoring' });
      }
      console.warn(e);
    }
  };

  public getFrequencies = () => {
    return this.frequencies;
  };
  public getVolumes = () => this.volumes;
  public clearFrequencies = () => undefined;

  public stopMonitoring = async () => {
    if (!this.startedMonitoring) return;
    this.startedMonitoring = false;
    this.run++;
    this.interval && clearInterval(this.interval);
    this.stream?.getTracks().forEach(function (track) {
      track.stop();
    });
    this.stream = null;
    try {
      await this.context?.close();
    } catch (e) {
      console.log('MicInput.stoMonitoring error', e);
    }

    events.micMonitoringStopped.dispatch();
  };

  public getInputLag = () => 180;

  private calculateVolume(input: Float32Array) {
    let i;
    let sum = 0.0;
    for (i = 0; i < input.length; ++i) {
      sum += input[i] * input[i];
    }
    return Math.sqrt(sum / input.length);
  }
  public requestReadiness = () => Promise.resolve(true);

  public getStatus = () => 'ok' as const;
}

export default new SimplifiedMic();
