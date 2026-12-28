import { Browser, BrowserContext, expect, Page } from '@playwright/test';

import { Toolbar } from '../components/toolbar';
import navigateWithKeyboard from '../steps/navigate-with-keyboard';

export class MainMenuPagePO {
  constructor(
    private page: Page,
    private context: BrowserContext,
    private browser: Browser,
  ) {}

  toolbar = new Toolbar(this.page, this.context, this.browser);

  public get singSongButton() {
    return this.page.getByTestId('sing-a-song');
  }

  public async goToSingSong() {
    await this.singSongButton.click();
  }

  public async navigateToSongListWithKeyboard(remoteMic?: Page) {
    await navigateWithKeyboard(this.page, 'sing-a-song', remoteMic);
  }

  public get setupMicrophonesButton() {
    return this.page.getByTestId('select-input');
  }

  public async goToInputSelectionPage() {
    await this.setupMicrophonesButton.click();
  }

  public async goToSetting() {
    await this.page.getByTestId('settings').click();
  }

  public async goToHistory() {
    await this.page.getByTestId('history').click();
  }

  public get wrappedButton() {
    return this.page.getByTestId('wrapped');
  }

  public async goToWrapped() {
    await this.wrappedButton.click();
  }

  public get wrappedPrompt() {
    return this.page.getByTestId('wrapped-prompt-modal');
  }

  public async openWrappedFromPrompt() {
    await this.page.getByTestId('wrapped-prompt-open').click();
  }

  public async dismissWrappedPrompt() {
    await this.page.getByTestId('wrapped-prompt-dismiss').click();
  }

  public get leaderboardRows() {
    return this.page.getByTestId('leaderboard-row');
  }

  public async waitForContainer() {
    await expect(this.singSongButton).toBeVisible();
  }

  public get manageButton() {
    return this.page.getByTestId('manage-songs');
  }

  public async goToManageSongs() {
    await this.manageButton.click();
  }
}
