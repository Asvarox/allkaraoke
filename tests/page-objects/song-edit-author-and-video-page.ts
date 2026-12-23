import { Browser, BrowserContext, Page } from '@playwright/test';

export class SongEditAuthorAndVideoPagePO {
  constructor(
    private page: Page,
    private context: BrowserContext,
    private browser: Browser,
  ) {}

  public get pageContainer() {
    return this.page.getByTestId('author-and-vid');
  }

  public get previousButton() {
    return this.page.getByTestId('previous-button');
  }

  public async goBackToBasicInfoStep() {
    await this.previousButton.click();
  }

  public get nextButton() {
    return this.page.getByTestId('next-button');
  }

  public async goToSyncLyricsStep() {
    await this.nextButton.click();
  }

  public get authorNameInput() {
    return this.page.locator('[data-test="author-name"] input');
  }

  public async enterAuthorName(name: string) {
    await this.authorNameInput.fill(name);
  }

  public get authorUrlInput() {
    return this.page.locator('[data-test="author-url"] input');
  }

  public async enterAuthorURL(authorUrl: string) {
    await this.authorUrlInput.fill(authorUrl);
  }

  public get videoUrlInput() {
    return this.page.locator('[data-test="video-url"] input');
  }

  public async enterVideoURL(videoUrl: string) {
    await this.videoUrlInput.fill(videoUrl);
  }

  public get videoLookupButton() {
    return this.page.locator('[data-test="video-url"] [data-test="input-lookup"]');
  }

  public get invalidStepIcon() {
    return this.page.getByTestId('step-invalid');
  }

  public get invalidVideoAlert() {
    return this.page.getByTestId('invalid-video');
  }

  public async jumpToStep(name: 'Author and video data' | 'Fill song metadata') {
    await this.page.getByRole('tab', { name }).click();
  }
}
