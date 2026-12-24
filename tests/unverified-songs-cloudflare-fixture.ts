import { readFileSync } from 'fs';

import { BrowserContext } from '@playwright/test';

const unverifiedSongFixture = {
  sharedSongId: 'shared-cloudflare-e2e-song',
  songId: 'shared-cloudflare-e2e-song',
  title: 'Cloudflare Shared Unique Song',
  artist: 'Cloudflare Artist',
  language: ['English'],
  videoId: 'koBUXESJZ8g',
};

const songTxt = readFileSync('./tests/fixtures/songs/shared-cloudflare-e2e.txt', { encoding: 'utf-8' });

/** Serves an unverified song as the Worker would. Songs get to its storage from the allkaraoke-songs repo only. */
export const mockUnverifiedSong = async (context: BrowserContext) => {
  await context.route(
    ({ pathname }) => pathname === '/unverified-songs',
    (route) => {
      const query = new URL(route.request().url()).searchParams.get('query')?.toLowerCase() ?? '';
      const { artist, title } = unverifiedSongFixture;
      const isMatch = [artist, title].some((value) => value.toLowerCase().includes(query));

      return route.fulfill({ json: isMatch ? [unverifiedSongFixture] : [] });
    },
  );
  await context.route(
    ({ pathname }) => pathname === '/unverified-song',
    (route) => route.fulfill({ json: { ...unverifiedSongFixture, songTxt } }),
  );
};
