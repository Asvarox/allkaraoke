import { expect, test } from '@playwright/test';

import { BoardEntry } from '../src/modules/leaderboard/types';
import { initTestMode, mockSongs } from './helpers';
import initialise from './page-objects/initialise';

let pages: ReturnType<typeof initialise>;

const song = 'e2e-multitrack-polish-1994';
const language = 'Polish';

/** A board made here rather than sung: the local Durable Object holds whatever earlier specs left. */
const BOARD: BoardEntry[] = Array.from({ length: 60 }, (_, index) => ({
  name: `Rival ${index + 1}`,
  country: index % 2 ? 'pl' : 'de',
  score: 3_000_000 - index * 50_000,
  artist: 'E2E',
  title: 'Test',
  songId: song,
  tolerance: 2,
  createdAt: Date.now() - index * 60_000,
}));

test.beforeEach(async ({ page, context, browser }) => {
  pages = initialise(page, context, browser);
  await initTestMode({ page, context });
  await mockSongs({ page, context });

  // Answers like the Worker: the window of rows either side of where `score` would land
  await page.route('**/leaderboard-song?*', (route) => {
    const score = Number(new URL(route.request().url()).searchParams.get('score') ?? 0);
    const position = BOARD.filter((entry) => entry.score >= score).length + 1;
    const offset = Math.max(0, position - 1 - 25);
    return route.fulfill({
      json: { entries: BOARD.slice(offset, offset + 50), total: BOARD.length, startPosition: offset + 1, position },
    });
  });
});

test('a solo singer sees where their score ranks on the song leaderboard while singing', async ({ page }) => {
  test.slow();
  await page.goto('/?e2e-test');
  await pages.landingPage.enterTheGame();
  await pages.mainMenuPage.goToInputSelectionPage();
  await pages.inputSelectionPage.selectComputersMicrophone();
  await pages.computersMicConnectionPage.goToMainMenu();
  await pages.mainMenuPage.goToSingSong();

  await pages.songLanguagesPage.ensureSongLanguageIsSelected(language);
  await pages.songLanguagesPage.continueAndGoToSongList();

  await pages.songListPage.focusSong(song);
  await pages.songListPage.approveSelectedSongByKeyboard();
  await pages.songPreviewPage.navigateToGoNextWithKeyboard();
  await pages.songPreviewPage.navigateToPlayTheSongWithKeyboard();
  await pages.calibration.approveDefaultCalibrationSetting();

  const board = page.getByTestId('solo-leaderboard');
  await expect(board).toBeVisible({ timeout: 30_000 });

  // Starts below the whole board, with the last run right above
  const self = board.getByTestId('solo-leaderboard-self');
  await expect(self).toContainText(`${BOARD.length + 1}.`);
  await expect(board.getByTestId('solo-leaderboard-entry').first()).toContainText(`Rival ${BOARD.length}`);
  await page.screenshot({ path: 'test-results/solo-leaderboard.png' });
});
