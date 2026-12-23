import { expect, test } from '@playwright/test';

import { initTestMode, mockSongs } from './helpers';
import initialise from './page-objects/initialise';

let pages: ReturnType<typeof initialise>;
test.beforeEach(async ({ page, context, browser }) => {
  pages = initialise(page, context, browser);
  await initTestMode({ page, context });
  await mockSongs({ page, context });
});

const editedSong = {
  songID: 'e2e-single-english-1995',
  url: 'sourceUrl',
  authorName: 'author',
  authorURL: 'authorUrl',
  videoURL: 'https://www.youtube.com/watch?v=koBUXESJZ8g',
  language: 'English',
  releaseYear: '1995',
  bpm: '200',
};

test('Edit song', async ({ page }) => {
  await page.goto('/?e2e-test');
  await pages.landingPage.enterTheGame();

  await test.step('Go to Edit Song Page and pick up the song to edit', async () => {
    await pages.mainMenuPage.goToManageSongs();
    await pages.manageSongsPage.goToEditSongs();
    await pages.editSongsPage.editSong(editedSong.songID);
  });

  await test.step('Check basic song info', async () => {
    await expect(pages.songEditBasicInfoPage.urlSourceInput).toHaveValue(editedSong.url);
  });

  await test.step('Check info about author and video', async () => {
    await pages.songEditBasicInfoPage.goToAuthorAndVideoStep();
    await expect(pages.songEditAuthorAndVideoPage.authorNameInput).toHaveValue(editedSong.authorName);
    await expect(pages.songEditAuthorAndVideoPage.authorUrlInput).toHaveValue(editedSong.authorURL);
    await expect(pages.songEditAuthorAndVideoPage.videoUrlInput).toHaveValue(editedSong.videoURL);
  });

  await test.step('Cleared video URL stays cleared and can be replaced', async () => {
    await pages.songEditAuthorAndVideoPage.enterVideoURL('');
    await expect(pages.songEditAuthorAndVideoPage.videoUrlInput).toHaveValue('');
    await pages.songEditAuthorAndVideoPage.enterVideoURL(editedSong.videoURL);
    await expect(pages.songEditAuthorAndVideoPage.videoUrlInput).toHaveValue(editedSong.videoURL);
  });

  await test.step('Go to sync lyrics to video Step', async () => {
    await pages.songEditAuthorAndVideoPage.goToSyncLyricsStep();
    await expect(pages.songEditSyncLyricsToVideoPage.pageContainer).toBeVisible();
  });

  await test.step('Check song metadata', async () => {
    await pages.songEditSyncLyricsToVideoPage.goToMetadataStep();
    await expect(pages.songEditMetadataPage.songLanguageElement).toContainText(editedSong.language);
    await expect(pages.songEditMetadataPage.releaseYearInput).toHaveValue(editedSong.releaseYear);
    await expect(pages.songEditMetadataPage.bpmSongInput).toHaveValue(editedSong.bpm);
  });
});

test('Song with an invalid video link can not be saved', async ({ page }) => {
  await page.goto('/?e2e-test');
  await pages.landingPage.enterTheGame();
  await pages.mainMenuPage.goToManageSongs();
  await pages.manageSongsPage.goToEditSongs();
  await pages.editSongsPage.editSong(editedSong.songID);
  await pages.songEditBasicInfoPage.goToAuthorAndVideoStep();
  await expect(pages.songEditAuthorAndVideoPage.videoUrlInput).toHaveValue(editedSong.videoURL);
  await expect(pages.songEditAuthorAndVideoPage.invalidStepIcon).not.toBeVisible();

  for (const invalidLink of ['https://example.com/video', '']) {
    await test.step(`Saving is blocked for "${invalidLink}"`, async () => {
      await pages.songEditAuthorAndVideoPage.enterVideoURL(invalidLink);
      await expect(pages.songEditAuthorAndVideoPage.invalidStepIcon).toBeVisible();

      await pages.songEditAuthorAndVideoPage.jumpToStep('Fill song metadata');
      await expect(pages.songEditAuthorAndVideoPage.invalidStepIcon).toBeVisible();
      await expect(pages.songEditAuthorAndVideoPage.invalidVideoAlert).toBeVisible();
      await expect(pages.songEditMetadataPage.saveButton).toBeDisabled();
      await page.keyboard.press('Shift+Enter');
      await expect(pages.songEditMetadataPage.pageContainer).toBeVisible();

      await pages.songEditAuthorAndVideoPage.jumpToStep('Author and video data');
    });
  }

  await test.step('Fixing the link unblocks saving', async () => {
    await pages.songEditAuthorAndVideoPage.enterVideoURL('https://youtu.be/W9nZ6u15yis');
    await expect(pages.songEditAuthorAndVideoPage.invalidStepIcon).not.toBeVisible();
    await pages.songEditAuthorAndVideoPage.jumpToStep('Fill song metadata');
    await expect(pages.songEditAuthorAndVideoPage.invalidVideoAlert).not.toBeVisible();
    await expect(pages.songEditMetadataPage.saveButton).toBeEnabled();
  });
});
