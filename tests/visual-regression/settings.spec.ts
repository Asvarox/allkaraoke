import { expect } from '@playwright/test';

import initialise from '../page-objects/initialise';
import { visual } from './visual';

visual('Settings', async ({ page, context, browser, makeScreenshot }) => {
  const pages = initialise(page, context, browser);

  await page.goto('/settings/?e2e-test');
  await expect(page.getByTestId('calibration-settings')).toBeVisible();
  await makeScreenshot('main');

  await page.getByTestId('remote-mics-settings').click();
  await expect(page.getByTestId('back-button')).toBeVisible();
  await makeScreenshot('remote-mics');
  await page.getByTestId('back-button').click();

  await page.getByTestId('calibration-settings').click();
  // The circle replaces the "Click here" prompt only once the video plays, which can outlast the screenshot
  await expect(pages.calibration.circleAnimationToSyncVideoAndSound).toBeVisible({ timeout: 15_000 });
  await makeScreenshot('calibration');
});
