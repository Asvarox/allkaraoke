import { Packr } from 'msgpackr';

import { SEMITONE } from '~/consts';
import type { PerformanceRecording } from '~/modules/songs/stats/performance-recording';
import pitchFromFrequency, { frequencyToPitch } from '~/modules/utils/pitch-from-frequency';
import pitchToFrequency from '~/modules/utils/pitch-to-frequency';

// Apart from the rest of the recording code, which pulls in the app, so the e2e tests can seed recordings

/**
 * Stored as gzipped msgpack. Readings become whole ms and cents (1/100 of a semitone), each kept as
 * the step from the one before, so most fit in a byte - far finer than what changes a note's score.
 * Records let msgpack write the note keys once instead of for every note.
 */
const packr = new Packr({ useRecords: true });

const fromCents = (cents: number) => pitchToFrequency(SEMITONE + cents / 100);

/**
 * The nearest cent, unless it reads back as another semitone than the reading - which happens within
 * half a cent of halfway between two - then the next cent on the reading's side. Version 1 recordings
 * kept the nearest cent always; both read back the same way.
 */
const toCents = (frequency: number) => {
  const pitch = pitchFromFrequency(frequency);
  const nearest = Math.round((frequencyToPitch(frequency) - SEMITONE) * 100);
  return [nearest, nearest - 1, nearest + 1].find((cents) => pitchFromFrequency(fromCents(cents)) === pitch) ?? nearest;
};

const toSteps = (values: number[]) => values.map((value, i) => value - (i > 0 ? values[i - 1] : 0));
const fromSteps = (steps: number[]) => {
  let value = 0;
  return steps.map((step) => (value += step));
};

const gzip = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());

export async function encodePerformanceRecording(recording: PerformanceRecording) {
  const packed = packr.pack({
    ...recording,
    singers: recording.singers.map((singer) => ({
      ...singer,
      timestamps: toSteps(singer.timestamps.map(Math.round)),
      frequencies: toSteps(singer.frequencies.map(toCents)),
    })),
  });
  return gzip(packed, new CompressionStream('gzip'));
}

export async function decodePerformanceRecording(bytes: Uint8Array): Promise<PerformanceRecording> {
  const recording = packr.unpack(await gzip(bytes, new DecompressionStream('gzip'))) as PerformanceRecording;
  return {
    ...recording,
    singers: recording.singers.map((singer) => ({
      ...singer,
      timestamps: fromSteps(singer.timestamps),
      frequencies: fromSteps(singer.frequencies).map(fromCents),
    })),
  };
}
