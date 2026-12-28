import { expect } from '@playwright/test';

import { mockLeaderboard, mockSongs } from '../helpers';
import initialise from '../page-objects/initialise';
import { openMenuWithSungSongs } from '../steps/open-menu-with-sung-songs';
import { visual } from './visual';

// The slides themselves are captured in Storybook, these are the ways into them from the menu
visual('Wrapped in the main menu', async ({ page, context, browser, makeScreenshot }) => {
  const pages = initialise(page, context, browser);
  const today = new Date('2026-12-15T18:00:00');

  await mockSongs({ page, context });
  await mockLeaderboard({ page, context }, { now: today });
  await openMenuWithSungSongs(page, pages.mainMenuPage, { today, count: 142 });

  await expect(pages.mainMenuPage.leaderboardRows.first()).toBeVisible();
  await expect(pages.mainMenuPage.wrappedPrompt).toBeVisible();
  await makeScreenshot('prompt', { fullPage: false });

  // With the keyboard, for the mouse not to hover over a tile afterwards
  await page.keyboard.press('Backspace');
  await expect(pages.mainMenuPage.wrappedPrompt).not.toBeVisible();
  await expect(pages.mainMenuPage.wrappedButton).toBeVisible();
  await makeScreenshot('tile');
});
