import { Browser, BrowserContext, expect, Page } from '@playwright/test';

export class HistoryPagePO {
  constructor(
    private page: Page,
    private context: BrowserContext,
    private browser: Browser,
  ) {}

  public get container() {
    return this.page.getByTestId('history-page');
  }

  public get emptyState() {
    return this.page.getByTestId('history-empty-state');
  }

  public get entries() {
    return this.page.locator('[data-test^="history-entry-"]');
  }

  public async expectEntryCount(count: number) {
    await expect(this.entries).toHaveCount(count);
  }

  public get selectedRunTitle() {
    return this.page.getByTestId('run-title');
  }

  public get pitchReplay() {
    return this.page.getByTestId('pitch-replay');
  }

  public get noBreakdown() {
    return this.page.getByTestId('no-breakdown');
  }
}
