import { getClientId } from '~/modules/leaderboard/identity';
import { SONG_SHARING_PATHS, SongShareInput, SongUnshareInput } from '~/modules/song-sharing/types';

// Browsers drop `keepalive` requests with bodies over 64 KiB, and song TXTs can be bigger
const KEEPALIVE_MAX_BODY_BYTES = 60 * 1024;

type WithoutClientId<T> = Omit<T, 'clientId'>;

// Requests for one song go out in order, so an unshare right after a share isn't overtaken by it
const pendingBySongId = new Map<string, Promise<void>>();

const send = async (path: string, input: object) => {
  const body = JSON.stringify({ ...input, clientId: getClientId() });
  // keepalive lets the request finish when the player leaves the page right after sharing
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: new TextEncoder().encode(body).byteLength <= KEEPALIVE_MAX_BODY_BYTES,
  });

  if (!response.ok) throw new Error(`Song sharing request to ${path} failed with ${response.status}`);
};

/** Fire-and-forget, like the PostHog events it mirrors: failures are only logged */
const sendInOrder = (songId: string, path: string, input: object) => {
  const request = (pendingBySongId.get(songId) ?? Promise.resolve())
    .then(() => send(path, input))
    .catch((error) => console.warn(error));
  pendingBySongId.set(songId, request);
  request.then(() => {
    if (pendingBySongId.get(songId) === request) pendingBySongId.delete(songId);
  });

  return request;
};

export const sendSongShare = (input: WithoutClientId<SongShareInput>) =>
  sendInOrder(input.songId, SONG_SHARING_PATHS.share, input);

export const sendSongUnshare = (input: WithoutClientId<SongUnshareInput>) =>
  sendInOrder(input.songId, SONG_SHARING_PATHS.unshare, input);
