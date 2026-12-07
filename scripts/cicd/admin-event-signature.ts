import { createHash, createHmac, pbkdf2Sync, timingSafeEqual } from 'node:crypto';

// Must match src/routes/admin/admin-event-signature.ts, which signs admin share/unshare events in the browser
const ADMIN_EVENT_KEY_SALT = 'allkaraoke-admin-song-events';
const ADMIN_EVENT_KEY_ITERATIONS = 100_000;
// Between signing in the browser and PostHog receiving it; a replay inside it only repeats the same action
const MAX_SIGNATURE_AGE_MS = 24 * 3600 * 1000;

export interface AdminEventFields {
  event: string;
  songId: string | null;
  song: string | null;
  removeBuiltIn: boolean | string | null;
  adminSig: string | null;
  adminSignedAt: string | null;
  createdAt: string;
}

export const deriveAdminSigningKey = (password: string) =>
  pbkdf2Sync(password, ADMIN_EVENT_KEY_SALT, ADMIN_EVENT_KEY_ITERATIONS, 32, 'sha256');

export const isRemoveBuiltIn = (value: AdminEventFields['removeBuiltIn']) => value === true || value === 'true';

export const signAdminEvent = (key: Buffer, fields: Omit<AdminEventFields, 'adminSig' | 'createdAt'>) => {
  const songHash = fields.song ? createHash('sha256').update(fields.song).digest('hex') : '';
  const message = [
    fields.event,
    fields.songId ?? '',
    songHash,
    isRemoveBuiltIn(fields.removeBuiltIn) ? '1' : '0',
    fields.adminSignedAt ?? '',
  ].join('\n');

  return createHmac('sha256', key).update(message).digest('hex');
};

/** True when the event was signed with the admin password's key, for exactly these contents, around when it was sent */
export const isValidAdminEvent = (key: Buffer, fields: AdminEventFields) => {
  if (!fields.adminSig || !fields.adminSignedAt) return false;

  const signedAt = new Date(fields.adminSignedAt).getTime();
  const createdAt = new Date(fields.createdAt).getTime();
  if (Number.isNaN(signedAt) || Number.isNaN(createdAt) || Math.abs(createdAt - signedAt) > MAX_SIGNATURE_AGE_MS) {
    return false;
  }

  const expected = Buffer.from(signAdminEvent(key, fields), 'hex');
  const actual = Buffer.from(fields.adminSig, 'hex');

  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
