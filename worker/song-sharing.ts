import { getUnverifiedSongsKv, UnverifiedSongsEnv } from '../functions/unverified-songs-env';
import { SONG_SHARING_PATHS, SongSubmission } from '../src/modules/song-sharing/types';

export interface SongSharingEnv extends UnverifiedSongsEnv {
  SONG_SHARING_RATE_LIMITER?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
}

// The jobs of the allkaraoke-songs repo read the submissions from KV - keep its worker/admin/song-sharing.ts in sync
const SUBMISSION_PREFIX = 'song-submission:';

const MAX_CLIENT_ID_LENGTH = 200;
// KV keys are at most 512 bytes; the editor's generated ids can pass 200 characters
const MAX_SONG_ID_BYTES = 512 - SUBMISSION_PREFIX.length;
// The longest catalogue TXT is under 40 KB
const MAX_SONG_TXT_BYTES = 128 * 1024;
// JSON escaping can double a TXT (newlines, quotes); the rest of the body is small
const MAX_BODY_BYTES = 2 * MAX_SONG_TXT_BYTES + 4 * 1024;

const jsonHeaders = { 'Content-Type': 'application/json' };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: jsonHeaders });

const error = (status: number, message: string) => json({ error: message }, status);

const isBoundedString = (value: unknown, maxLength: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;

const encoder = new TextEncoder();

const isBoundedBytes = (value: unknown, maxBytes: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && encoder.encode(value).byteLength <= maxBytes;

const isOptionalBoolean = (value: unknown) => value === undefined || typeof value === 'boolean';

const TOO_LARGE = Symbol('too large');

/** Reads at most MAX_BODY_BYTES, so an oversized body is never buffered whole */
const readBoundedText = async (request: Request): Promise<string | typeof TOO_LARGE> => {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return TOO_LARGE;
  if (!request.body) return '';

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    length += chunk.value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      return TOO_LARGE;
    }
    chunks.push(chunk.value);
  }

  const bytes = new Uint8Array(length);
  chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.byteLength), 0);
  return new TextDecoder().decode(bytes);
};

const readJson = async (request: Request): Promise<Record<string, unknown> | null | typeof TOO_LARGE> => {
  try {
    const text = await readBoundedText(request);
    if (text === TOO_LARGE) return TOO_LARGE;
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

interface WriteContext {
  kv: KVNamespace;
  body: Record<string, unknown>;
  clientId: string;
  now: number;
}

type WriteHandler = (context: WriteContext) => Promise<Response>;

/** Last share wins, whoever shared it - the promotion job takes whatever is there */
const handleShare: WriteHandler = async ({ kv, body, clientId, now }) => {
  if (
    !isBoundedBytes(body.songId, MAX_SONG_ID_BYTES) ||
    !isBoundedBytes(body.songTxt, MAX_SONG_TXT_BYTES) ||
    !isOptionalBoolean(body.isBuiltIn)
  ) {
    return error(400, 'Invalid share');
  }

  const submission: SongSubmission = {
    songId: body.songId,
    songTxt: body.songTxt,
    isBuiltIn: !!body.isBuiltIn,
    clientId,
    submittedAt: now,
  };
  await kv.put(`${SUBMISSION_PREFIX}${body.songId}`, JSON.stringify(submission));

  return json({ ok: true });
};

/** Withdraws the player's own submission. Once promoted, it is the admins' to decide. */
const handleUnshare: WriteHandler = async ({ kv, body, clientId }) => {
  if (!isBoundedBytes(body.songId, MAX_SONG_ID_BYTES)) return error(400, 'Invalid unshare');

  const key = `${SUBMISSION_PREFIX}${body.songId}`;
  const submission = await kv.get<SongSubmission>(key, 'json');
  if (submission?.clientId === clientId) await kv.delete(key);

  return json({ ok: true });
};

const writeHandlers: Record<string, WriteHandler> = {
  [SONG_SHARING_PATHS.share]: handleShare,
  [SONG_SHARING_PATHS.unshare]: handleUnshare,
};

export const isSongSharingPath = (pathname: string) => pathname in writeHandlers;

/** Public write side: players' shares and unshares */
export const handleSongSharingWrite = async (request: Request, env: SongSharingEnv, pathname: string) => {
  if (request.method !== 'POST') return error(405, 'Method not allowed');

  const kv = getUnverifiedSongsKv(env);
  if (!kv) return error(500, 'Song sharing storage is not configured');

  // Before reading the body, so oversized or malformed requests still use up the limit
  const rateLimit = await env.SONG_SHARING_RATE_LIMITER?.limit({
    key: request.headers.get('cf-connecting-ip') ?? 'unknown',
  });
  if (rateLimit && !rateLimit.success) return error(429, 'Too many requests');

  const body = await readJson(request);
  if (body === TOO_LARGE) return error(413, 'Payload too large');
  if (!body || !isBoundedString(body.clientId, MAX_CLIENT_ID_LENGTH)) return error(400, 'Invalid body');

  return writeHandlers[pathname]({ kv, body, clientId: body.clientId, now: Date.now() });
};
