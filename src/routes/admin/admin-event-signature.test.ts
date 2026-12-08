import { describe, expect, it } from 'vitest';

import { deriveAdminSigningKey, signAdminEventWithKey } from './admin-event-signature';

// Same vectors as the allkaraoke-songs import test, keep them in sync
describe('signAdminEventWithKey', () => {
  const adminSignedAt = '2026-12-06T10:00:00.000Z';

  it('signs a share event by its song contents', async () => {
    const key = await deriveAdminSigningKey('test-password');
    const sig = await signAdminEventWithKey(key, {
      event: 'share-song',
      song: '#TITLE:Test\n#ARTIST:Me\n',
      adminSignedAt,
    });

    expect(sig).toBe('f8984471b3e08494af24f39244d4510f4c847a979fbd8d03d9ad521482b1cc23');
  });

  it('signs a removal event', async () => {
    const key = await deriveAdminSigningKey('test-password');
    const sig = await signAdminEventWithKey(key, {
      event: 'unshare-song',
      songId: 'me-test',
      removeBuiltIn: true,
      adminSignedAt,
    });

    expect(sig).toBe('37bd5eb730d6de5bc1c85bd3e2caf245f0b6ceb09366a9461ad2337b665d1f38');
  });

  it('gives a different signature for another password', async () => {
    const event = { event: 'unshare-song', songId: 'me-test', adminSignedAt } as const;
    const sigA = await signAdminEventWithKey(await deriveAdminSigningKey('a'), event);
    const sigB = await signAdminEventWithKey(await deriveAdminSigningKey('b'), event);

    expect(sigA).not.toBe(sigB);
  });
});
