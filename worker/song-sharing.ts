import { isAuthorizedUnverifiedSongsAdmin } from '../functions/unverified-songs-browser-admin-auth';
import {
  getUnverifiedSongsAdminToken,
  getUnverifiedSongsKv,
  getUnverifiedSongsRequestToken,
  UnverifiedSongsEnv,
} from '../functions/unverified-songs-env';
import { CatalogChange, SONG_SHARING_PATHS, SongSharingList, SongSubmission } from '../src/modules/song-sharing/types';

export interface SongSharingEnv extends UnverifiedSongsEnv {
  ADMIN_PANEL_PASSWORD?: string;
  SONG_SHARING_RATE_LIMITER?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
}

const SUBMISSION_PREFIX = 'song-submission:';
const CATALOG_CHANGE_PREFIX = 'catalog-change:';

const MAX_CLIENT_ID_LENGTH = 200;
// KV keys are at most 512 bytes; the editor's generated ids can pass 200 characters
const MAX_SONG_ID_BYTES = 512 - Math.max(SUBMISSION_PREFIX.length, CATALOG_CHANGE_PREFIX.length);
// The longest catalogue TXT is under 40 KB
const MAX_SONG_TXT_BYTES = 128 * 1024;
// JSON escaping can double a TXT (newlines, quotes); the rest of the body is small
const MAX_BODY_BYTES = 2 * MAX_SONG_TXT_BYTES + 4 * 1024;
// Keeps a page of the largest TXTs well under the Worker's 128 MB memory limit
const MAX_VALUE_PAGE_SIZE = 25;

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

// Admin panel: catalogue decisions, behind the admin password

export const ADMIN_CATALOG_CHANGES_PATH = '/admin/catalog-changes';

const toCatalogChange = (body: Record<string, unknown> | null, now: number): CatalogChange | null => {
  if (!body || !isBoundedBytes(body.songId, MAX_SONG_ID_BYTES)) return null;
  if (body.action === 'remove') return { songId: body.songId, action: 'remove', updatedAt: now };
  if (body.action === 'upsert' && isBoundedBytes(body.songTxt, MAX_SONG_TXT_BYTES)) {
    return { songId: body.songId, action: 'upsert', songTxt: body.songTxt, updatedAt: now };
  }

  return null;
};

/** An admin adds, updates or removes a catalogue song; the song import applies it */
export const handleAdminCatalogChange = async (request: Request, env: SongSharingEnv) => {
  if (!isAuthorizedUnverifiedSongsAdmin(request, env)) return error(401, 'Unauthorized');
  if (request.method !== 'PUT') return error(405, 'Method not allowed');

  const kv = getUnverifiedSongsKv(env);
  if (!kv) return error(500, 'Song sharing storage is not configured');

  const body = await readJson(request);
  if (body === TOO_LARGE) return error(413, 'Payload too large');
  const change = toCatalogChange(body, Date.now());
  if (!change) return error(400, 'Invalid catalog change');

  await kv.put(`${CATALOG_CHANGE_PREFIX}${change.songId}`, JSON.stringify(change));

  return json({ ok: true });
};

// Jobs (allkaraoke-songs): same token as /unverified-songs-admin

export const SONG_SHARING_ADMIN_PREFIX = '/song-sharing-admin/';

const listValues = async <T>(kv: KVNamespace, prefix: string, cursor: string | null): Promise<SongSharingList<T>> => {
  const page = await kv.list({ prefix, cursor, limit: MAX_VALUE_PAGE_SIZE });
  const values = await Promise.all(page.keys.map(({ name }) => kv.get<T>(name, 'json')));

  return {
    items: values.filter((value): value is T => value !== null),
    cursor: page.list_complete ? null : page.cursor,
  };
};

/** Deletes the key unless it was written again since the job read it */
const deleteIfUnchanged = async (kv: KVNamespace, key: string, field: 'submittedAt' | 'updatedAt', at: number) => {
  const current = await kv.get<Record<string, unknown>>(key, 'json');
  if (current && current[field] !== at) return false;

  await kv.delete(key);
  return true;
};

const readNumberParam = (url: URL, name: string) => {
  const value = Number(url.searchParams.get(name) ?? '');
  return url.searchParams.has(name) && Number.isFinite(value) ? value : null;
};

export const handleSongSharingAdmin = async (request: Request, env: SongSharingEnv, pathname: string) => {
  const expectedToken = getUnverifiedSongsAdminToken(env);
  if (!expectedToken || getUnverifiedSongsRequestToken(request) !== expectedToken) {
    return error(401, 'Unauthorized');
  }

  const kv = getUnverifiedSongsKv(env);
  if (!kv) return error(500, 'Song sharing storage is not configured');

  const url = new URL(request.url);
  const resource = `${request.method} ${pathname.slice(SONG_SHARING_ADMIN_PREFIX.length)}`;
  const cursor = url.searchParams.get('cursor');
  const id = url.searchParams.get('id');

  switch (resource) {
    case 'GET submissions':
      return json(await listValues<SongSubmission>(kv, SUBMISSION_PREFIX, cursor));

    case 'DELETE submissions': {
      const submittedAt = readNumberParam(url, 'submittedAt');
      if (!id || submittedAt === null) return error(400, 'Missing id or submittedAt');

      return json({ deleted: await deleteIfUnchanged(kv, `${SUBMISSION_PREFIX}${id}`, 'submittedAt', submittedAt) });
    }

    case 'GET catalog-changes':
      return json(await listValues<CatalogChange>(kv, CATALOG_CHANGE_PREFIX, cursor));

    case 'DELETE catalog-changes': {
      const updatedAt = readNumberParam(url, 'updatedAt');
      if (!id || updatedAt === null) return error(400, 'Missing id or updatedAt');

      return json({ deleted: await deleteIfUnchanged(kv, `${CATALOG_CHANGE_PREFIX}${id}`, 'updatedAt', updatedAt) });
    }

    default:
      return error(404, 'Not found');
  }
};
