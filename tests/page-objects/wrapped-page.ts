import { Browser, BrowserContext, Page } from '@playwright/test';

import { Toolbar } from '../components/toolbar';

export class WrappedPagePO {
  constructor(
    private page: Page,
    private context: BrowserContext,
    private browser: Browser,
  ) {}

  toolbar = new Toolbar(this.page, this.context, this.browser);

  public get startButton() {
    return this.page.getByTestId('wrapped-start');
  }

  public slide(id: string) {
    return this.page.locator(`[data-test="wrapped-page"][data-slide="${id}"]`);
  }

  public async start() {
    await this.startButton.click();
  }

  public async goToNextSlide() {
    await this.page.getByTestId('wrapped-next').click();
  }

  public async goToPreviousSlide() {
    await this.page.getByTestId('wrapped-previous').click();
  }

  public get summary() {
    return this.page.getByTestId('wrapped-summary');
  }

  public async watchAgain() {
    await this.page.getByTestId('wrapped-replay').click();
  }

  public get lockedMessage() {
    return this.page.getByTestId('wrapped-locked');
  }

  public async goToMainMenu() {
    await this.page.getByTestId('wrapped-exit').click();
  }
}
