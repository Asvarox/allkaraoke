import { readFileSync, readdirSync } from 'fs';

import { BrowserContext, Page } from '@playwright/test';

import { Song, SongInstrumental } from '../src/interfaces';
import { BoardEntry } from '../src/modules/leaderboard/types';
import { getSongPreview } from '../src/modules/songs/utils';
import convertSongToTxt from '../src/modules/songs/utils/convert-song-to-txt';
import convertTxtToSong from '../src/modules/songs/utils/convert-txt-to-song';

const EXCLUDED_SONGS = ['shared-cloudflare-e2e'];
const songs = readdirSync('./tests/fixtures/songs/')
  .filter((file) => file.endsWith('.txt'))
  .filter((file) => !EXCLUDED_SONGS.includes(file.replace('.txt', '')))
  .map((file) => ({
    song: convertTxtToSong(readFileSync(`./tests/fixtures/songs/${file}`, { encoding: 'utf-8' })),
  }));

/** One of the songs `mockSongs` serves, by id */
export const getMockSong = (id: string) => {
  const found = songs.find(({ song }) => song.id === id);
  if (!found) throw new Error(`No mock song ${id}`);
  return found.song;
};

export const mockSongs = async ({ page }: { page: Page; context: BrowserContext }) => {
  const index = songs.map(({ song }) => getSongPreview(song));
  await page.route('/songs/index.json', (route) => route.fulfill({ status: 200, body: JSON.stringify(index) }));

  await page.route('/most-popular-songs.json', (route) => route.fulfill({ status: 200, body: JSON.stringify({}) }));

  for (const song of songs) {
    await page.route(`/songs/${song.song.id}.txt`, (route) =>
      route.fulfill({ status: 200, body: convertSongToTxt(song.song) }),
    );
  }
};

/** A catalog where only `popular` songs make the "Selection" playlist. Songs are copies of one fixture */
export const mockSongCatalog = async (
  page: Page,
  catalog: Array<{ artist: string; title: string; popular?: boolean }>,
) => {
  const entries = catalog.map(({ artist, title, popular }, index) => ({
    song: { ...getMockSong('e2e-single-english-1995'), id: `e2e-catalog-${index}`, artist, title },
    popular,
  }));
  const popularIds = entries.filter(({ popular }) => popular).map(({ song }) => song.id);

  await page.route('/songs/index.json', (route) =>
    route.fulfill({ status: 200, body: JSON.stringify(entries.map(({ song }) => getSongPreview(song))) }),
  );
  await page.route('/most-popular-songs.json', (route) =>
    route.fulfill({ status: 200, body: JSON.stringify({ English: popularIds }) }),
  );
};

/** Gives one mocked song an instrumental video. Call after `mockSongs` - the later routes win */
export const mockSongInstrumental = async (page: Page, songId: string, instrumental: SongInstrumental) => {
  const withInstrumental = (song: Song) => (song.id === songId ? { ...song, instrumental } : song);
  const index = songs.map(({ song }) => getSongPreview(withInstrumental(song)));
  await page.route('/songs/index.json', (route) => route.fulfill({ status: 200, body: JSON.stringify(index) }));

  const { song } = songs.find(({ song }) => song.id === songId)!;
  await page.route(`/songs/${songId}.txt`, (route) =>
    route.fulfill({ status: 200, body: convertSongToTxt(withInstrumental(song)) }),
  );
};

export const initTestMode = async ({ context }: { page: Page; context: BrowserContext }) => {
  await context.addInitScript(() => {
    window.isE2ETests = true;
  });
};

const BOARD_SONGS = [
  { artist: 'Bon Jovi', title: 'Livin on a Prayer' },
  { artist: 'ABBA', title: 'Dancing Queen' },
  { artist: 'Queen', title: 'Bohemian Rhapsody' },
  { artist: 'Adele', title: 'Rolling in the Deep' },
  { artist: 'Linkin Park', title: 'Numb' },
];

/**
 * A full global board, for a screen whose point is what a long one does to it. The rows are made
 * here rather than sung: the local Durable Object holds whatever earlier specs happened to submit,
 * which is neither this many rows nor the same rows twice.
 *
 * Everything a row renders is fixed — the dates are whole days back so the relative date each one
 * shows cannot drift mid-run, and the flags, which come from flagcdn.com, are stubbed with a plain
 * swatch so a screenshot never waits on a CDN.
 */
export const mockLeaderboard = async (
  { page }: { page: Page; context: BrowserContext },
  // `now` has to match the page's clock when that one is pinned, for the relative dates to hold
  { count = 50, now = new Date() }: { count?: number; now?: Date } = {},
) => {
  const entries: BoardEntry[] = Array.from({ length: count }, (_, index) => ({
    name: `E2E Player ${String(index + 1).padStart(2, '0')}`,
    country: 'pl',
    score: 1_200_000 - index * 7_531,
    ...BOARD_SONGS[index % BOARD_SONGS.length],
    songId: `e2e-board-song-${index % BOARD_SONGS.length}`,
    // 1-based, and only ever Medium or Hard: Easy never reaches the global board
    tolerance: (index % 2) + 1,
    createdAt: now.getTime() - ((index % 13) + 1) * 24 * 60 * 60 * 1000,
  }));

  // Both boards, as the Christmas one is the default tab while the Christmas features are on
  await page.route(
    (url) => url.pathname === '/leaderboard' || url.pathname === '/leaderboard/christmas',
    (route) => route.fulfill({ status: 200, body: JSON.stringify({ generatedAt: now.getTime(), entries }) }),
  );
  await page.route('https://flagcdn.com/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2"><rect width="3" height="2" fill="#3f5170"/></svg>',
    }),
  );
};

/**
 * One song's board, the one the song preview shows — the same board whatever the song or difficulty,
 * for the same reasons as {@link mockLeaderboard}.
 */
export const mockSongLeaderboard = async ({ page, context }: { page: Page; context: BrowserContext }, count = 12) => {
  await mockLeaderboard({ page, context });

  await page.route(
    (url) => url.pathname === '/leaderboard-song',
    (route) => {
      const params = new URL(route.request().url()).searchParams;
      const entries: BoardEntry[] = Array.from({ length: count }, (_, index) => ({
        name: `E2E Player ${String(index + 1).padStart(2, '0')}`,
        country: 'pl',
        score: 2_400_000 - index * 7_531,
        ...BOARD_SONGS[0],
        songId: params.get('songId') ?? '',
        tolerance: Number(params.get('tolerance')),
        createdAt: Date.now() - ((index % 13) + 1) * 24 * 60 * 60 * 1000,
      }));

      return route.fulfill({
        status: 200,
        body: JSON.stringify({ entries, total: count, startPosition: 1, position: null }),
      });
    },
  );
};

export const mockRandom = async ({ context }: { page: Page; context: BrowserContext }, randomValue = 0.5) => {
  await context.addInitScript((randomValue) => {
    window.Math.random = () => randomValue;
  }, randomValue);
};

interface SimDevice {
  id: string;
  label: string;
  channels?: number;
}
export const stubUserMedia = async ({ context, page }: { page: Page; context: BrowserContext }) => {
  await context.addInitScript(() => {
    let mediaDevices: SimDevice[] = [
      {
        id: 'default',
        label: 'Default device',
      },
    ];

    const getMediaDevices = () => {
      const data = mediaDevices.map((device) => ({
        deviceId: device.id,
        groupId: device.id,
        kind: 'audioinput',
        label: device.label,
        getCapabilities: () => ({
          channelCount: {
            max: device.channels ?? 1,
          },
        }),
      }));

      console.log(data);
      return data;
    };

    const getUserMedia = async (capabilities: MediaStreamConstraints) => {
      // @ts-expect-error deviceId is not in the types
      if (capabilities.audio?.deviceId?.exact) {
        // @ts-expect-error deviceId is not in the types
        const device = mediaDevices.find((device) => device.id === capabilities.audio?.deviceId.exact);

        if (!device) {
          throw new OverconstrainedError('Device not found');
        } else {
          return {
            getAudioTracks: () => [
              {
                getSettings: () => ({
                  deviceId: device.id,
                  channelCount: device.channels ?? 1,
                }),
              },
            ],
          };
        }
      }
    };

    console.log(AudioBuffer);

    const callbacks: Record<string, Array<() => void>> = {
      devicechange: [],
    };
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: () => Promise.resolve(getMediaDevices()),
        addEventListener: (e: 'devicechange', callback: () => void) => callbacks[e].push(callback),
        removeEventListener: (e: 'devicechange', callback: () => void) =>
          (callbacks[e] = callbacks[e].filter((cb) => cb !== callback)),
      },
    });

    Object.defineProperty(window, 'mediaSimulator', {
      value: {
        connectMediaDevices: (...devices: SimDevice[]) => {
          mediaDevices.push(...devices);
          callbacks.devicechange.forEach((cb) => cb());
        },
        disconnectMediaDevices: (...devices: SimDevice[]) => {
          mediaDevices = mediaDevices.filter((device) => !devices.some((removed) => removed.id === device.id));

          callbacks.devicechange.forEach((cb) => cb());
        },
      },
    });
  });

  return {
    connectDevices: (...deviceList: SimDevice[]) =>
      page.evaluate(
        ([devices]) => {
          // @ts-expect-error mediaSimulator is not in the types
          window.mediaSimulator.connectMediaDevices(...devices);
        },
        [deviceList],
      ),
    disconnectDevices: (...deviceList: SimDevice[]) =>
      page.evaluate(
        ([devices]) => {
          // @ts-expect-error mediaSimulator is not in the types
          window.mediaSimulator.disconnectMediaDevices(...devices);
        },
        [deviceList],
      ),
  };
};
