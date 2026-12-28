import { expect, test } from '@playwright/test';

import { initTestMode, mockSongs } from './helpers';
import initialise from './page-objects/initialise';
import navigateWithKeyboard from './steps/navigate-with-keyboard';
import { openMenuWithSungSongs } from './steps/open-menu-with-sung-songs';

let pages: ReturnType<typeof initialise>;
test.beforeEach(async ({ page, context, browser }) => {
  pages = initialise(page, context, browser);
  await initTestMode({ page, context });
  await mockSongs({ page, context });
});

const today = new Date('2026-12-15T18:00:00');

test('Wrapped plays back the year from the menu', async ({ page }) => {
  await openMenuWithSungSongs(page, pages.mainMenuPage, { today, count: 12 });

  await test.step('Open Wrapped from the menu', async () => {
    await pages.mainMenuPage.goToWrapped();
    await expect(pages.wrappedPage.startButton).toBeVisible();
  });

  await test.step('Go through the first slides and back', async () => {
    await pages.wrappedPage.start();
    await expect(pages.wrappedPage.slide('totals')).toContainText('12 songs');

    await pages.wrappedPage.goToNextSlide();
    await expect(pages.wrappedPage.slide('months')).toContainText('June');

    await pages.wrappedPage.goToPreviousSlide();
    await expect(pages.wrappedPage.slide('totals')).toBeVisible();
  });

  await test.step('Go through the rest with the keyboard', async () => {
    const remaining = ['months', 'hours', 'session', 'artists', 'song', 'best'];
    for (const id of remaining) {
      await page.keyboard.press('ArrowRight');
      await expect(pages.wrappedPage.slide(id)).toBeVisible();
    }
    await expect(pages.wrappedPage.slide('best')).toContainText('Alex');
  });

  await test.step('The summary gathers the highlights', async () => {
    await expect(async () => {
      await page.keyboard.press('ArrowRight');
      await expect(pages.wrappedPage.summary).toBeVisible({ timeout: 200 });
    }).toPass();

    await expect(pages.wrappedPage.summary).toContainText('French Test');
    await expect(pages.wrappedPage.summary).toContainText('Croissant');
    await expect(pages.wrappedPage.summary).toContainText('12 songs');
  });

  await test.step('Watch it again, then leave to the menu', async () => {
    await pages.wrappedPage.watchAgain();
    await expect(pages.wrappedPage.slide('totals')).toBeVisible();

    await page.keyboard.press('Backspace');
    await expect(pages.mainMenuPage.wrappedButton).toBeVisible();
  });
});

test('The menu points to Wrapped once after a lot of songs', async ({ page }) => {
  await openMenuWithSungSongs(page, pages.mainMenuPage, { today, count: 51 });

  await test.step('Dismissing the prompt leaves the player in the menu', async () => {
    await expect(pages.mainMenuPage.wrappedPrompt).toContainText('51 songs');
    await pages.mainMenuPage.dismissWrappedPrompt();
    await expect(pages.mainMenuPage.wrappedPrompt).not.toBeVisible();
  });

  await test.step('It does not come back', async () => {
    await page.reload();
    // Shows only once the history is read, which is when the prompt would
    await expect(pages.mainMenuPage.wrappedButton).toBeVisible();
    await expect(pages.mainMenuPage.wrappedPrompt).not.toBeVisible();
  });

  await test.step('The tile is there to reach with the keyboard', async () => {
    // A row of its own, under the other two
    await navigateWithKeyboard(page, 'history');
    await page.keyboard.press('ArrowDown');
    await expect(pages.mainMenuPage.wrappedButton).toHaveAttribute('data-e2e-focused', 'true');
    await page.keyboard.press('Enter');
    await expect(pages.wrappedPage.startButton).toBeVisible();
  });
});

test('The prompt in the menu opens Wrapped', async ({ page }) => {
  await openMenuWithSungSongs(page, pages.mainMenuPage, { today, count: 51 });

  await pages.mainMenuPage.openWrappedFromPrompt();
  await pages.wrappedPage.start();
  await expect(pages.wrappedPage.slide('totals')).toContainText('51 songs');

  await test.step('Backspace closes the phone connection dialog and not Wrapped', async () => {
    await pages.wrappedPage.toolbar.quickConnectPhone();
    await expect(pages.wrappedPage.toolbar.closeQuickConnectPhoneButton).toBeVisible();
    await page.keyboard.press('Backspace');
    await expect(pages.wrappedPage.toolbar.closeQuickConnectPhoneButton).not.toBeVisible();
    await expect(pages.wrappedPage.slide('totals')).toBeVisible();
  });
});

test('Wrapped stays locked until enough songs are sung', async ({ page }) => {
  await openMenuWithSungSongs(page, pages.mainMenuPage, { today, count: 9 });

  await page.goto('/wrapped/?e2e-test');
  await expect(pages.wrappedPage.lockedMessage).toContainText('1 more song');

  await pages.wrappedPage.goToMainMenu();
  await expect(pages.mainMenuPage.singSongButton).toBeVisible();
});
