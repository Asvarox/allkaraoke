import { describe, expect, it } from 'vitest';

import { deriveAdminEventKey } from './admin-event-key';

describe('deriveAdminEventKey', () => {
  // Same vector as the allkaraoke-songs import test, keep them in sync
  it('derives a PBKDF2-SHA256 hex key from the password', async () => {
    await expect(deriveAdminEventKey('test-password')).resolves.toBe(
      'e0c540a20487b5258eb90379499c9110a57aead695c8dc75d1b4c12cfb9ab4e3',
    );
  });

  it('gives different keys for different passwords', async () => {
    expect(await deriveAdminEventKey('a')).not.toBe(await deriveAdminEventKey('b'));
  });
});
