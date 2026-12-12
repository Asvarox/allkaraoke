import { Browser, BrowserContext, expect, Page } from '@playwright/test';

import { REVEAL_DURATION } from '~/routes/game/singing/post-game/views/results/score-utils';

/** The results screen plays the whole song back before a score reaches its total, and the reveal
 * eases out, so for its last second a score sits a fraction short of its final value. An assertion
 * on the final value has to outlast the whole reveal plus however long the screen took to mount —
 * the default expect timeout is shorter than the reveal itself. */
const FINAL_SCORE_TIMEOUT = REVEAL_DURATION + 7_000;

export class PostGameResultsPagePO {
  constructor(
    private page: Page,
    private context: BrowserContext,
    private browser: Browser,
  ) {}

  public get skipScoreElement() {
    return this.page.getByTestId('skip-animation-button');
  }

  public async skipScoresAnimation() {
    await this.skipScoreElement.click({ timeout: 20_000 });
  }

  public getPlayerNameElement(playerNumber: number) {
    return this.page.getByTestId(`player-${playerNumber}-name`);
  }

  public async expectPlayerNameToBeDisplayed(playerNumber: number, playerName: string) {
    await expect(this.getPlayerNameElement(playerNumber)).toHaveText(`${playerName}`);
  }

  public get playersNamesCoopElement() {
    return this.page.getByTestId(`player-0-name`);
  }

  public async expectPlayersNamesCoopToBeDisplayed(player1Name: string, player2Name: string) {
    await expect(this.playersNamesCoopElement).toHaveText(`${player1Name}, ${player2Name}`);
  }

  public getPlayerScoreElement(playerNumber: number) {
    return this.page.getByTestId(`player-${playerNumber}-score`);
  }

  public async expectPlayerScoreValueToBe(playerNumber: number, expectedValue: string) {
    await expect(this.getPlayerScoreElement(playerNumber)).toHaveAttribute('data-score', expectedValue, {
      timeout: FINAL_SCORE_TIMEOUT,
    });
  }

  public get playersCoopScoreElement() {
    return this.page.getByTestId(`player-0-score`);
  }

  public async waitForPlayersScoreToBeGreaterThan(expected: number) {
    await expect(async () => {
      const p1score = await this.playersCoopScoreElement.getAttribute('data-score');

      expect(parseInt(p1score!, 10)).toBeGreaterThan(expected);
    }).toPass({ timeout: 10_000 });
  }

  public get nextButton() {
    return this.page.getByTestId('highscores-button');
  }

  public async goToHighScoresStep() {
    await this.nextButton.click();
  }

  public get watchReplayButton() {
    return this.page.getByTestId('watch-replay-button');
  }

  public async watchReplay() {
    await this.watchReplayButton.click();
  }
}
