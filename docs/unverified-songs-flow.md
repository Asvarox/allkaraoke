# Unverified Songs Flow (Cloudflare KV)

Unverified songs are songs shared by players that aren't in the catalogue. This Worker only reads them, for players.
Storing, reviewing, auto-aligning and removing them is done by the admin panel and the jobs of the allkaraoke-songs repo,
whose Worker binds the same KV namespace. See `admin/README.md` there.

## What the app does

- Searches them via `GET /unverified-songs?query=` (requires `query`, supports `limit`, capped at 25).
- Loads one via `GET /unverified-song?id=<sharedSongId>`.
- Shows them as the `Unverified songs` group in Song Selection when regular search results are low.

## Main components

- Reads of the KV storage: `functions/unverified-songs-store.ts`
- Endpoints: `functions/unverified-songs.ts`, `functions/unverified-song.ts`
- Client: `src/modules/songs/unverified-songs/api.ts`
- Merging into the song list: `src/routes/sing-a-song/song-selection/hooks/use-song-list.ts`

## Storage contract

The keys and shapes are shared with `worker/admin/unverified-songs-store.ts` of the allkaraoke-songs repo. Change both.

- `shared-song:<sharedSongId>` - the song's record
- `shared-songs-index` - the index that listing and search use
- `unverified-song-alignment:<sharedSongId>` - an auto-alignment, with the `updated` of the record it was made from.
  `GET /unverified-song` serves its `songTxt` instead of the record's, unless the record has moved on or an admin saved
  it (`reviewedAt`).

Players' shares and unshares go the other way: `worker/song-sharing.ts` stores them under `song-submission:<songId>`, and
the jobs of the allkaraoke-songs repo pick them up.

## Setup

`wrangler.jsonc` needs the `SHARED_SONGS_KV` binding, with the same `id` as in the allkaraoke-songs repo. Without it the
endpoints return 500 with `Unverified songs storage is not configured`.
