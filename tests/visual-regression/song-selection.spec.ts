import { expect } from '@playwright/test';

import { mockRandom, mockSongCatalog, mockSongLeaderboard, mockSongs } from '../helpers';
import { SongLanguagesPagePO } from '../page-objects/song-languages-page';
import { SongListPagePO } from '../page-objects/song-list-page';
import { visual, VIEWPORTS } from './visual';

const songID = 'e2e-single-english-1995';

visual('Song selection', async ({ page, context, browser, makeScreenshot }) => {
  await mockSongs({ page, context });
  // The opened preview shows the song's leaderboard, which is otherwise whatever the local board holds
  await mockSongLeaderboard({ page, context });
  // The "Selection" playlist featured on load picks a random song - mock Math.random for a stable baseline
  await mockRandom({ page, context }, 0);

  const songLanguagesPage = new SongLanguagesPagePO(page, context, browser);
  const songListPage = new SongListPagePO(page, context, browser);

  await page.goto('/game/?e2e-test');

  // First run shows the language picker before the song list
  await songLanguagesPage.ensureAllLanguagesAreSelected();
  await songLanguagesPage.continueAndGoToSongList();

  await expect(songListPage.songListContainer).toBeVisible();
  await makeScreenshot('list');

  await songListPage.openPreviewForSong(songID);
  await expect(page.getByTestId('game-mode-setting')).toBeVisible();
  // Phones open the board's tab first, the rest show it beside the players
  await expect(page.getByTestId('song-preview-leaderboard-row').first()).toBeVisible();
  await makeScreenshot('preview');
});

const sectionArtist = 'Album Artist';
// The list scrolls inside the page, so only a taller window gets the whole expanded section in the shot
const SECTION_VIEWPORT_HEIGHTS: Record<number, number> = {
  [VIEWPORTS.desktop.width]: 2200,
  [VIEWPORTS.tablet.width]: 2200,
  [VIEWPORTS['mobile-portrait'].width]: 3200,
};

// One viewport per card layout: 3, 2 and 1 songs in a row
visual(
  'Song selection artist section',
  ['desktop', 'tablet', 'mobile-portrait'],
  async ({ page, context, browser, viewport, makeScreenshot }) => {
    await mockSongCatalog(page, [
      { artist: sectionArtist, title: 'Song 1', popular: true },
      { artist: sectionArtist, title: 'Song 2', popular: true },
      ...['Song 3', 'Song 4', 'Song 5', 'Song 6', 'Song 7'].map((title) => ({ artist: sectionArtist, title })),
      // Not in a section, so a separator goes between it and the section
      { artist: 'Another Artist', title: 'Only song', popular: true },
    ]);
    await mockRandom({ page, context }, 0);
    await page.setViewportSize({ width: viewport.width, height: SECTION_VIEWPORT_HEIGHTS[viewport.width] });

    const songLanguagesPage = new SongLanguagesPagePO(page, context, browser);
    const songListPage = new SongListPagePO(page, context, browser);

    await page.goto('/game/?e2e-test');
    await songLanguagesPage.ensureAllLanguagesAreSelected();
    await songLanguagesPage.continueAndGoToSongList();

    await expect(songListPage.getArtistSection(sectionArtist)).toBeVisible();
    await expect(songListPage.getArtistMoreTile(sectionArtist)).toBeVisible();
    await expect(songListPage.getSongCardByTitle('Only song')).toBeVisible();
    await makeScreenshot('collapsed');

    await songListPage.getArtistMoreTile(sectionArtist).click();
    await expect(songListPage.getArtistMoreTile(sectionArtist)).not.toBeVisible();
    await expect(songListPage.getSongCardByTitle('Song 7')).toBeVisible();
    await makeScreenshot('expanded');
  },
);
