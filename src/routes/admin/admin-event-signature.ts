import { getAdminPassword } from './admin-password';

/**
 * Admin share/unshare events are signed, so the song import can tell them apart from players' ones whatever the
 * browser's PostHog user id is. The signature covers the event's contents, so a copied one can't vouch for anything
 * else. The allkaraoke-songs import verifies it with the same scheme - keep the two in sync.
 */
export const ADMIN_EVENT_KEY_SALT = 'allkaraoke-admin-song-events';
export const ADMIN_EVENT_KEY_ITERATIONS = 100_000;

export interface AdminSignedEvent {
  event: 'share-song' | 'unshare-song';
  songId?: string | null;
  song?: string | null;
  removeBuiltIn?: boolean | null;
  adminSignedAt: string;
}

const encoder = new TextEncoder();

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

const sha256Hex = async (text: string) => toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

/** One field per line, the song by its hash */
export const buildAdminEventMessage = async ({ event, songId, song, removeBuiltIn, adminSignedAt }: AdminSignedEvent) =>
  [event, songId ?? '', song ? await sha256Hex(song) : '', removeBuiltIn ? '1' : '0', adminSignedAt].join('\n');

export const deriveAdminSigningKey = async (password: string) => {
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: encoder.encode(ADMIN_EVENT_KEY_SALT),
      iterations: ADMIN_EVENT_KEY_ITERATIONS,
    },
    baseKey,
    256,
  );

  return crypto.subtle.importKey('raw', bits, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
};

export const signAdminEventWithKey = async (key: CryptoKey, event: AdminSignedEvent) =>
  toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(await buildAdminEventMessage(event))));

const signingKeys = new Map<string, Promise<CryptoKey>>();

/** Signature properties for the event, none when not logged in as admin */
export const signAdminEvent = async (
  event: Omit<AdminSignedEvent, 'adminSignedAt'>,
  password = getAdminPassword(),
): Promise<{ adminSig?: string; adminSignedAt?: string }> => {
  if (!password) return {};

  if (!signingKeys.has(password)) {
    signingKeys.set(password, deriveAdminSigningKey(password));
  }
  const adminSignedAt = new Date().toISOString();
  const adminSig = await signAdminEventWithKey(await signingKeys.get(password)!, { ...event, adminSignedAt });

  return { adminSig, adminSignedAt };
};
