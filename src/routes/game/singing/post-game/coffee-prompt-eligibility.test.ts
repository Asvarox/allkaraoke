import { isEligibleForCoffeePrompt } from '~/routes/game/singing/post-game/coffee-prompt-eligibility';

const eligible = { songsSung: 3, completion: 0.95, bestScore: 1_500_000 };

describe('isEligibleForCoffeePrompt', () => {
  it('shows once two songs were sung before this one, sung through and scored well', () => {
    expect(isEligibleForCoffeePrompt(eligible)).toBe(true);
    expect(isEligibleForCoffeePrompt({ ...eligible, songsSung: 250 })).toBe(true);
  });

  it('waits until two songs have been sung before this one', () => {
    expect(isEligibleForCoffeePrompt({ ...eligible, songsSung: 2 })).toBe(false);
  });

  it('stays hidden while the count is unknown', () => {
    expect(isEligibleForCoffeePrompt({ ...eligible, songsSung: null })).toBe(false);
  });

  it('skips songs left before 80% of the way through', () => {
    expect(isEligibleForCoffeePrompt({ ...eligible, completion: 0.79 })).toBe(false);
    expect(isEligibleForCoffeePrompt({ ...eligible, completion: undefined })).toBe(false);
  });

  it('skips runs where nobody scored 800k', () => {
    expect(isEligibleForCoffeePrompt({ ...eligible, bestScore: 799_999 })).toBe(false);
  });
});
