import { getAdminPassword } from './admin-password';

/**
 * Song share/unshare events carry this key so the song import can tell admin events apart from players' ones,
 * whatever the browser's PostHog user id is. The allkaraoke-songs import derives the same key from the admin
 * password, so the salt and iteration count must stay in sync with it.
 */
export const ADMIN_EVENT_KEY_SALT = 'allkaraoke-admin-song-events';
export const ADMIN_EVENT_KEY_ITERATIONS = 100_000;

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

export const deriveAdminEventKey = async (password: string) => {
  const encoder = new TextEncoder();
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

  return toHex(bits);
};

const derivedKeys = new Map<string, Promise<string>>();

/** The key for the given (or stored) admin password, `undefined` when not logged in as admin */
export const getAdminEventKey = async (password = getAdminPassword()) => {
  if (!password) return undefined;

  if (!derivedKeys.has(password)) {
    derivedKeys.set(password, deriveAdminEventKey(password));
  }

  return derivedKeys.get(password);
};
