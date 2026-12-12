import { execSync } from 'child_process';
import fs from 'fs';
import { writeFile } from 'node:fs/promises';
import path from 'path';

import dotenv from 'dotenv';

import currentSongs from '../../public/songs/index.json';
import removedSongsJson from '../../public/songs/removed-songs.json';
import convertSongToTxt from '../../src/modules/songs/utils/convert-song-to-txt';
import convertTxtToSong from '../../src/modules/songs/utils/convert-txt-to-song';
import type { RemovedSongs } from '../../src/modules/songs/utils/removed-songs';
import {
  applyCommonSharedSongImportProcessing,
  normalizeSharedSongTxt,
} from '../../src/modules/songs/utils/shared-song-import-processing';
import { createYoutubeDurationProbeClient, type YoutubeDurationProbeClient } from '../youtube-duration-client';
import { deriveAdminSigningKey, isRemoveBuiltIn, isValidAdminEvent } from './admin-event-signature';
import { isUnverifiedSongsAdminConfigured, removeUnverifiedSongRecord } from './unverified-songs-admin-client';

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: true });

const REMOVED_SONGS_PATH = './public/songs/removed-songs.json';
const removedSongs: RemovedSongs = removedSongsJson;

const SONGS_DIR = path.resolve('./public/songs');
// Song ids come from PostHog events, so keep them from pointing outside the songs folder
const getSongFilePath = (id: string) => {
  const filePath = path.resolve(SONGS_DIR, `${id}.txt`);
  return path.dirname(filePath) === SONGS_DIR ? filePath : null;
};

type ImportedSongStatus = 'ADDED' | 'UPDATED' | 'DELETED' | 'SKIPPED' | 'BROKEN';

type PostHogEventRow = [
  songTxt: string | null,
  songId: string | null,
  createdAt: string,
  removeBuiltIn: boolean | string | null,
  event: string,
  userId: string | null,
  adminSig: string | null,
  adminSignedAt: string | null,
];

type ImportedSongSummary = {
  id: string;
  status: ImportedSongStatus;
};

(async () => {
  let maxId = currentSongs.reduce((acc, song) => Math.max(acc, song.shortId ?? 0), 0);
  let durationProbeClient: YoutubeDurationProbeClient | null = null;
  const summaryOutputPath = process.env.IMPORT_SONGS_SUMMARY_PATH;
  const importedSongs = new Map<string, ImportedSongSummary>();

  const { requestPostHog } = require('../utils.cjs');

  const [userId, argDaysFrom = '', argDaysTo = ''] = process.argv.slice(2);

  if (!userId) {
    throw new Error('Missing user ID');
  }

  const daysFrom = argDaysFrom !== '' ? +argDaysFrom : 4;
  if (isNaN(daysFrom)) {
    throw new Error(`Invalid day from: "${argDaysFrom}"`);
  }
  const daysTo = argDaysTo !== '' ? +argDaysTo : 0;
  if (isNaN(daysTo)) {
    throw new Error(`Invalid day to: "${argDaysTo}"`);
  }
  const dateFrom = new Date();
  dateFrom.setDate(dateFrom.getDate() - daysFrom);

  const dateTo = new Date();
  dateTo.setDate(dateTo.getDate() - daysTo);

  // events table is partitioned and sorted by `timestamp`, not `created_at`, so bound it to avoid
  // a full-history scan. `timestamp` is capture time, so allow 7 days for events delivered late.
  const timestampFrom = new Date(dateFrom.getTime() - 7 * 24 * 3600 * 1000);
  const timestampTo = new Date(dateTo.getTime() + 24 * 3600 * 1000);

  const userIds = userId.split(',').map((s) => s.trim());
  const invalidUserId = userIds.find((id) => !/^[a-zA-Z0-9@._:-]+$/.test(id));
  if (invalidUserId) {
    throw new Error(`Invalid user ID: ${invalidUserId}`);
  }

  // Signed admin events also count when made from a browser whose PostHog user id isn't in the list
  const adminPassword = process.env.PROD_ADMIN_PANEL_PASSWORD;
  if (!adminPassword) {
    console.warn('PROD_ADMIN_PANEL_PASSWORD is missing, importing events of the listed user ids only');
  }
  const adminSigningKey = adminPassword ? deriveAdminSigningKey(adminPassword) : null;
  const signedEventsFilter = adminSigningKey ? ' or events.properties.adminSig IS NOT NULL' : '';

  const response = await requestPostHog(`query`, {
    method: 'POST',
    body: JSON.stringify({
      query: {
        kind: 'HogQLQuery',
        query: `
            select events.properties.song, events.properties.songId, events.created_at, events.properties.removeBuiltIn,
              events.event, events.properties.$user_id, events.properties.adminSig, events.properties.adminSignedAt
            from events
            where events.timestamp > toDateTime('${timestampFrom.toISOString()}')
              and events.timestamp < toDateTime('${timestampTo.toISOString()}')
              and events.created_at > toDateTime('${dateFrom.toISOString()}')
              and events.created_at < toDateTime('${dateTo.toISOString()}')
              and (events.properties.$user_id IN(${userIds.map((id) => `'${id}'`).join(',')})${signedEventsFilter})
              and event IN ('share-song', 'unshare-song')
            ORDER BY events.created_at ASC
            LIMIT 5000
        `,
      },
    }),
  });

  const addedSongs: string[] = [];
  const promotedSongs = new Set<string>();
  let removedSongsChanged = false;
  const rememberSongStatus = (id: string | undefined, status: ImportedSongStatus) => {
    const normalizedId = id?.trim();
    if (!normalizedId) {
      return;
    }

    importedSongs.set(normalizedId, {
      id: normalizedId,
      status,
    });
  };

  try {
    for (const [
      songTxt,
      songId,
      createdAt,
      removeBuiltInValue,
      event,
      eventUserId,
      adminSig,
      adminSignedAt,
    ] of response.results as PostHogEventRow[]) {
      let currentSongId = songId ?? undefined;
      const isListedUser = !!eventUserId && userIds.includes(eventUserId);
      const isSignedByAdmin =
        !!adminSigningKey &&
        isValidAdminEvent(adminSigningKey, {
          event,
          songId,
          song: songTxt,
          removeBuiltIn: removeBuiltInValue,
          adminSig,
          adminSignedAt,
          createdAt,
        });
      if (!isListedUser && !isSignedByAdmin) {
        console.log(`Skipping ${event} event with an invalid admin signature`, songId ?? '');
        continue;
      }
      // Only a signed event removes a built-in song, a listed user id alone can be faked
      const removeBuiltIn = isSignedByAdmin && isRemoveBuiltIn(removeBuiltInValue);

      try {
        if (!songTxt && songId) {
          const songFilePath = getSongFilePath(songId);
          if (!songFilePath) {
            rememberSongStatus(songId, 'BROKEN');
            console.log(`Skipping song ${songId}, its ID points outside public/songs`);
            continue;
          }
          if (removeBuiltIn) {
            // Removed by an admin - the tombstone keeps it from being imported again
            fs.rmSync(songFilePath, { force: true });
            if (!(songId in removedSongs)) {
              removedSongs[songId] = null;
              removedSongsChanged = true;
            }
            rememberSongStatus(songId, 'DELETED');
            console.log(`Removing song ${songId} from the library`);
          } else if (addedSongs.includes(songId)) {
            fs.rmSync(songFilePath, { force: true });
            rememberSongStatus(songId, 'DELETED');
            console.log(`Deleting song ${songId}`);
          } else {
            rememberSongStatus(songId, 'SKIPPED');
            console.log(`Song ${songId} marked as deleted, but not found in added songs, leaving as is`);
          }
          continue;
        }

        if (!songTxt) {
          rememberSongStatus(currentSongId, 'SKIPPED');
          console.log('Skipping song event without song contents', songId);
          continue;
        }

        const song = convertTxtToSong(normalizeSharedSongTxt(songTxt));
        currentSongId = song.id || currentSongId;
        if (!song.id) {
          rememberSongStatus(currentSongId, 'BROKEN');
          console.log('Song has no ID', song, songId);
          continue;
        }

        if (song.id in removedSongs) {
          rememberSongStatus(song.id, 'SKIPPED');
          console.log(`Skipping ${song.id}, it was removed as a duplicate (see public/songs/removed-songs.json)`);
          continue;
        }

        applyCommonSharedSongImportProcessing(song);

        promotedSongs.add(song.id);

        const songFilePath = getSongFilePath(song.id);
        if (!songFilePath) {
          rememberSongStatus(song.id, 'BROKEN');
          console.log(`Skipping song ${song.id}, its ID points outside public/songs`);
          continue;
        }
        const oldSong = fs.existsSync(songFilePath)
          ? convertTxtToSong(fs.readFileSync(songFilePath, 'utf-8'))
          : undefined;
        if (oldSong) {
          song.artistOrigin = song.artistOrigin ?? oldSong.artistOrigin;
          song.shortId = oldSong.shortId;
        } else {
          addedSongs.push(song.id);
          song.shortId = ++maxId;
          rememberSongStatus(song.id, 'ADDED');
        }

        if (song.video) {
          try {
            if (!durationProbeClient) {
              durationProbeClient = await createYoutubeDurationProbeClient(8000);
            }

            song.duration = await durationProbeClient.getDuration(song.video);
            console.log(`Fetched duration for ${song.id}: ${song.duration}s`);
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.warn(`Could not fetch duration for ${song.id}: ${errorMessage}`);
            song.duration = song.duration ?? oldSong?.duration;
          }
        }

        // The instrumental is a separate video with its own length
        if (song.instrumental) {
          try {
            if (!durationProbeClient) {
              durationProbeClient = await createYoutubeDurationProbeClient(8000);
            }

            song.instrumental.duration = await durationProbeClient.getDuration(song.instrumental.video);
            console.log(`Fetched instrumental duration for ${song.id}: ${song.instrumental.duration}s`);
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.warn(`Could not fetch instrumental duration for ${song.id}: ${errorMessage}`);
            const sameVideo = oldSong?.instrumental?.video === song.instrumental.video;
            song.instrumental.duration =
              song.instrumental.duration ?? (sameVideo ? oldSong?.instrumental?.duration : undefined);
          }
        }

        if (oldSong) {
          // Leave the file untouched if the only change would be the last update date
          const oldSongTxt = convertSongToTxt(oldSong);
          if (convertSongToTxt({ ...song, lastUpdate: oldSong.lastUpdate }) === oldSongTxt) {
            rememberSongStatus(song.id, 'SKIPPED');
            console.log(`Song ${song.id} has no changes besides last update, skipping`);
            continue;
          }
          rememberSongStatus(song.id, 'UPDATED');
        }

        fs.writeFileSync(songFilePath, convertSongToTxt(song));
        console.log(`Added/updated song ${song.id} - SID ${song.shortId}`);
      } catch (e) {
        rememberSongStatus(currentSongId, 'BROKEN');
        console.warn(`Couldn't convert song`, songId, e, songTxt);
      }
    }

    if (removedSongsChanged) {
      const sortedRemovedSongs = Object.fromEntries(Object.entries(removedSongs).sort(([a], [b]) => (a < b ? -1 : 1)));
      fs.writeFileSync(REMOVED_SONGS_PATH, `${JSON.stringify(sortedRemovedSongs, null, 2)}\n`);
    }

    console.log('Updating song data');
    execSync(`pnpm tsx scripts/update-last-update.ts ${addedSongs.map((s) => `./public/songs/${s}.txt`).join(' ')}`, {
      stdio: 'inherit',
    });

    if (isUnverifiedSongsAdminConfigured()) {
      console.log('Cleaning up promoted shared songs from Cloudflare pending pool');
      for (const songId of promotedSongs) {
        try {
          await removeUnverifiedSongRecord(songId);
        } catch (error) {
          console.warn(`Failed to remove shared song ${songId} from Cloudflare pending pool`, error);
        }
      }
    } else {
      console.warn(
        'Skipping shared songs cleanup: UNVERIFIED_SONGS_ADMIN_URL or UNVERIFIED_SONGS_ADMIN_TOKEN is missing',
      );
    }

    require('../generate-index');
  } finally {
    if (durationProbeClient) {
      await durationProbeClient.close();
    }

    const summary = {
      importedSongs: Array.from(importedSongs.values()),
    };

    if (summaryOutputPath) {
      try {
        await writeFile(summaryOutputPath, JSON.stringify(summary, null, 2));
      } catch (error) {
        console.warn('Failed to write import songs summary output', { summaryOutputPath, error });
      }
    }

    console.log(JSON.stringify(summary, null, 2));
  }
})();
