import { milliseconds, Section, SingSetup } from '~/interfaces';
import type { GameStateClass } from '~/modules/game-engine/game-state/game-state';
import { PlayerNumber } from '~/modules/players/player-number';
import { SCORING_VERSION } from '~/modules/songs/stats/merged-track-score-fix';
import {
  decodePerformanceRecording,
  encodePerformanceRecording,
} from '~/modules/songs/stats/performance-recording-codec';

/**
 * What each singer's mic heard during one song, kept to later break the run down and replay it.
 *
 * Only voiced readings are kept: silence never scores (see `appendFrequencyToPlayerNotes`), so
 * dropping it loses nothing, and scoring the readings again against `tracks` gives back the notes
 * the game scored.
 *
 * Readings are timed against the video, not the chart, and the chart and its timing are
 * snapshotted. So when the song is edited later (a new gap or BPM, moved or retimed notes), a run
 * can still be scored as it was, or mapped onto the new chart.
 */
export interface PerformanceRecording {
  /**
   * 1: a reading within half a cent of halfway between two semitones can read back as the other one,
   * so scored differently than in the game. 2: reads back as the semitone the game scored
   */
  version: 1 | 2;
  recordedAt: string;
  /** `SCORING_VERSION` at the time, to tell runs scored under older rules apart */
  scoringVersion: number;
  song: {
    id: string;
    /** Tells whether the song was edited since, when compared with its current `lastUpdate` */
    lastUpdate: string | undefined;
    artist: string;
    title: string;
    /** The video sung to - the instrumental's when `setup.instrumental` is set */
    video: string;
    /** Chart timing of that video at the time: beat 0 is at `gap` ms, a beat lasts 60000 / bpm / bar ms */
    gap: milliseconds;
    bpm: number;
    bar: number;
  };
  setup: { id: string; mode: SingSetup['mode'] | undefined; tolerance: number; instrumental: boolean };
  /** The charts sung, as they were at the time */
  tracks: Array<{ sections: Section[] }>;
  singers: RecordedSinger[];
}

export interface RecordedSinger {
  name: string;
  playerNumber: PlayerNumber;
  /** Index into `PerformanceRecording.tracks` */
  trackIndex: number;
  /** Ms the input lagged behind the video. Already taken out of `timestamps` */
  inputLag: milliseconds;
  /** Video time in ms of each reading */
  timestamps: milliseconds[];
  /** Hz, one per reading */
  frequencies: number[];
}

/** A stored recording is ~10-20kB per singer, so only the most recent ones are kept */
export const MAX_STORED_RECORDINGS = 200;

export function capturePerformance(
  gameState: GameStateClass,
  describePlayer: (playerNumber: PlayerNumber) => { name: string; inputLag: milliseconds },
): PerformanceRecording | undefined {
  const song = gameState.getSong();
  if (!song) return undefined;
  const setup = gameState.getSingSetup();

  const tracks: PerformanceRecording['tracks'] = [];
  const trackIndexOf = (sections: Section[]) => {
    const existing = tracks.findIndex((track) => track.sections === sections);
    if (existing !== -1) return existing;
    tracks.push({ sections });
    return tracks.length - 1;
  };

  const singers = gameState.getPlayers().map((playerState): RecordedSinger => {
    const voiced = playerState.getPlayerFrequencies().filter((record) => record.frequency > 0);
    const { name, inputLag } = describePlayer(playerState.getNumber());

    return {
      name,
      playerNumber: playerState.getNumber(),
      trackIndex: trackIndexOf(playerState.getTrack().sections),
      inputLag,
      // The game times readings from the chart's beat 0, so this undoes it
      timestamps: voiced.map((record) => record.timestamp + song.gap),
      frequencies: voiced.map((record) => record.frequency),
    };
  });

  return {
    version: 2,
    recordedAt: new Date().toISOString(),
    scoringVersion: SCORING_VERSION,
    song: {
      id: song.id,
      lastUpdate: song.lastUpdate,
      artist: song.artist,
      title: song.title,
      video: song.video,
      gap: song.gap,
      bpm: song.bpm,
      bar: song.bar,
    },
    setup: {
      id: setup?.id ?? '',
      mode: setup?.mode,
      tolerance: gameState.getTolerance(),
      instrumental: !!setup?.instrumental,
    },
    tracks,
    singers,
  };
}

interface RecordingStore {
  setItem: (key: string, value: Uint8Array) => Promise<unknown>;
  getItem: (key: string) => Promise<Uint8Array | null>;
  removeItem: (key: string) => Promise<void>;
  keys: () => Promise<string[]>;
}

/** Keeps the bytes as they are (the shared memory storage would JSON them), apart from other entries */
const createMemoryStore = (): RecordingStore => {
  const items = new Map<string, Uint8Array>();
  return {
    setItem: async (key, value) => items.set(key, value),
    getItem: async (key) => items.get(key) ?? null,
    removeItem: async (key) => void items.delete(key),
    keys: async () => [...items.keys()],
  };
};

let store: Promise<RecordingStore> | null = null;

async function getStorage() {
  if (!store) {
    store =
      'localStorage' in globalThis
        ? import('localforage')
            .then(({ default: localForage }): RecordingStore =>
              localForage.createInstance({ name: 'performance-recordings' }),
            )
            .catch((e: unknown) => {
              console.error(e);
              return createMemoryStore();
            })
        : Promise.resolve(createMemoryStore());
  }
  return store;
}

/** Ids start with the time they were made at, so sorting them puts the oldest first */
export const createRecordingId = (singId: string) => `${String(Date.now()).padStart(15, '0')}-${singId}`;

export async function storePerformanceRecording(id: string, recording: PerformanceRecording) {
  const db = await getStorage();
  await db.setItem(id, await encodePerformanceRecording(recording));

  const ids = (await db.keys()).sort();
  await Promise.all(ids.slice(0, Math.max(0, ids.length - MAX_STORED_RECORDINGS)).map((key) => db.removeItem(key)));
}

export async function fetchPerformanceRecording(id: string) {
  const bytes = await (await getStorage()).getItem(id);
  return bytes ? decodePerformanceRecording(bytes) : null;
}
