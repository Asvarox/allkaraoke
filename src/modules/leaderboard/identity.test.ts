import { afterEach, describe, expect, it } from 'vitest';

import { clearIdentity, getPrefilledName, LeaderboardNameSetting } from '~/modules/leaderboard/identity';

describe('getPrefilledName', () => {
  afterEach(() => clearIdentity());

  it('prefers the stored name over the slot name', () => {
    LeaderboardNameSetting.set('Stored');

    expect(getPrefilledName('Slot')).toBe('Stored');
  });

  it('skips a stored name that renders blank, falling back to the slot name', () => {
    LeaderboardNameSetting.set('\u3164');

    expect(getPrefilledName('Slot')).toBe('Slot');
  });

  it('leaves the field empty when no candidate is visible', () => {
    LeaderboardNameSetting.set('\u3164');

    expect(getPrefilledName('\u200B')).toBe('');
  });
});
