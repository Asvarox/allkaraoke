import { expect, Page } from '@playwright/test';

import { getMockSong } from '../helpers';
import { MainMenuPagePO } from '../page-objects/main-menu-page';
import { seedPlayHistory } from './seed-play-history';

/** Opens the menu on the given day, with one evening in June 2026 already sung: every third song is another one */
export async function openMenuWithSungSongs(
  page: Page,
  mainMenuPage: MainMenuPagePO,
  { today, count }: { today: Date; count: number },
) {
  await page.goto('/menu/?e2e-test');
  await expect(mainMenuPage.singSongButton).toBeVisible();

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
  // Only now, as `performance.now` of a faked clock keeps counting through navigations. Animations
  // would start late by as long as the page before was open
  await page.clock.setFixedTime(today);
  await page.reload();
  await expect(mainMenuPage.singSongButton).toBeVisible();
}
