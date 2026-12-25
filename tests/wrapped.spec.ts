import { expect, Page, test } from '@playwright/test';

import { getMockSong, initTestMode, mockSongs } from './helpers';
import initialise from './page-objects/initialise';
import navigateWithKeyboard from './steps/navigate-with-keyboard';
import { seedPlayHistory } from './steps/seed-play-history';

let pages: ReturnType<typeof initialise>;
test.beforeEach(async ({ page, context, browser }) => {
  pages = initialise(page, context, browser);
  await initTestMode({ page, context });
  await mockSongs({ page, context });
});

/** Opens the menu on the given day, with one evening in June 2026 already sung: every third song is another one */
const openMenuWithSungSongs = async (page: Page, { today, count }: { today: string; count: number }) => {
  await page.clock.setFixedTime(new Date(today));
  await page.goto('/menu/?e2e-test');
  await expect(pages.mainMenuPage.singSongButton).toBeVisible();

  const favourite = getMockSong('e2e-croissant-french-1994');
  const other = getMockSong('e2e-single-english-1995');
  await seedPlayHistory(
    page,
    Array.from({ length: count }, (_, index) => ({
      song: index % 3 === 2 ? other : favourite,
      date: new Date(2026, 5, 13, 20, index * 5),
      mode: 'DUEL' as const,
      scores: [
        { name: 'Alex', score: 1_000_000 + index * 100_000 },
        { name: 'Sam', score: 1_500_000 },
      ],
    })),
  );
  await page.reload();
  await expect(pages.mainMenuPage.singSongButton).toBeVisible();
};

test('Wrapped plays back the year from the menu', async ({ page }) => {
  await openMenuWithSungSongs(page, { today: '2026-12-15T18:00:00', count: 12 });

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
  await openMenuWithSungSongs(page, { today: '2026-12-15T18:00:00', count: 51 });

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
    // In the header, above the second tile
    await navigateWithKeyboard(page, 'online');
    await page.keyboard.press('ArrowUp');
    await expect(pages.mainMenuPage.wrappedButton).toHaveAttribute('data-e2e-focused', 'true');
    await page.keyboard.press('Enter');
    await expect(pages.wrappedPage.startButton).toBeVisible();
  });
});

test('The prompt in the menu opens Wrapped', async ({ page }) => {
  await openMenuWithSungSongs(page, { today: '2026-12-15T18:00:00', count: 51 });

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
  await openMenuWithSungSongs(page, { today: '2026-12-15T18:00:00', count: 9 });

  await page.goto('/wrapped/?e2e-test');
  await expect(pages.wrappedPage.lockedMessage).toContainText('1 more song');

  await pages.wrappedPage.goToMainMenu();
  await expect(pages.mainMenuPage.singSongButton).toBeVisible();
});
