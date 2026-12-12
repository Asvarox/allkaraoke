import { describe, expect, it } from 'vitest';

import { deriveAdminSigningKey, isValidAdminEvent } from './admin-event-signature';

// Same vectors as src/routes/admin/admin-event-signature.test.ts (the browser signer), keep them in sync
const key = deriveAdminSigningKey('test-password');
const adminSignedAt = '2026-12-06T10:00:00.000Z';
const share = {
  event: 'share-song',
  songId: null,
  song: '#TITLE:Test\n#ARTIST:Me\n',
  removeBuiltIn: null,
  adminSig: 'f8984471b3e08494af24f39244d4510f4c847a979fbd8d03d9ad521482b1cc23',
  adminSignedAt,
  createdAt: '2026-12-06T10:00:02.000Z',
};
const removal = {
  event: 'unshare-song',
  songId: 'me-test',
  song: null,
  removeBuiltIn: true,
  adminSig: '37bd5eb730d6de5bc1c85bd3e2caf245f0b6ceb09366a9461ad2337b665d1f38',
  adminSignedAt,
  createdAt: '2026-12-06T10:00:02.000Z',
};

describe('isValidAdminEvent', () => {
  it('accepts events the game signed', () => {
    expect(isValidAdminEvent(key, share)).toBe(true);
    expect(isValidAdminEvent(key, removal)).toBe(true);
    expect(isValidAdminEvent(key, { ...removal, removeBuiltIn: 'true' })).toBe(true);
  });

  it('rejects a signature copied onto other contents', () => {
    expect(isValidAdminEvent(key, { ...share, song: '#TITLE:Other\n#ARTIST:Me\n' })).toBe(false);
    expect(isValidAdminEvent(key, { ...removal, songId: 'someone-else' })).toBe(false);
    expect(isValidAdminEvent(key, { ...removal, removeBuiltIn: null })).toBe(false);
  });

  it('rejects another password, a missing signature and an old one', () => {
    expect(isValidAdminEvent(deriveAdminSigningKey('other'), share)).toBe(false);
    expect(isValidAdminEvent(key, { ...share, adminSig: null })).toBe(false);
    expect(isValidAdminEvent(key, { ...share, createdAt: '2026-12-08T10:00:00.000Z' })).toBe(false);
  });
});
