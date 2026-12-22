import { useSyncExternalStore } from 'react';

import { Song } from '~/interfaces';
import { fetchSongFile } from '~/modules/songs/song-catalog';
import { getSongVersionKey, parseSongVersionKey, SongVersion } from '~/modules/songs/song-version';
import SongDao from '~/modules/songs/songs-service';
import convertSongToTxt from '~/modules/songs/utils/convert-song-to-txt';
import convertTxtToSong from '~/modules/songs/utils/convert-txt-to-song';
import { shareSong, unshareSong } from '~/routes/edit/share-songs-modal';

import { getAdminPassword } from './admin-password';
import { AutoAlignReviewContext, getAutoAlignReview, trackAutoAlignReview } from './auto-align-review';
import {
  deleteAdminSongQualityFlag,
  listAdminSongQualityFlags,
  putAdminCatalogChange,
  updateAdminUnverifiedSong,
} from './unverified-songs-admin-api';
import { markAdminSongVerified } from './verified-songs-counter';

export interface PendingAdminUnverifiedSongSave {
  sharedSongId: string;
  label: string;
}

export interface FailedAdminUnverifiedSongSave extends PendingAdminUnverifiedSongSave {
  message: string;
}

interface AdminUnverifiedSongSaves {
  pending: PendingAdminUnverifiedSongSave[];
  failed: FailedAdminUnverifiedSongSave[];
}

const pendingSaves = new Map<string, PendingAdminUnverifiedSongSave>();
const failedSaves = new Map<string, FailedAdminUnverifiedSongSave>();
const saveChains = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

let snapshot: AdminUnverifiedSongSaves = { pending: [], failed: [] };

const warnAboutPendingSaves = (event: BeforeUnloadEvent) => {
  event.preventDefault();
};

const publishSaves = () => {
  snapshot = { pending: [...pendingSaves.values()], failed: [...failedSaves.values()] };
  listeners.forEach((listener) => listener());

  if (typeof window === 'undefined') return;

  if (snapshot.pending.length > 0) {
    window.addEventListener('beforeunload', warnAboutPendingSaves);
  } else {
    window.removeEventListener('beforeunload', warnAboutPendingSaves);
  }
};

/** Which admin review entry a save resolves: an unverified song (by sharedSongId) or a reported library song. */
export interface AdminReviewSaveTarget {
  key: string;
  sharedSongId?: string;
  /** The reported video of a library song */
  version?: SongVersion;
  /** To track what the admin did with the auto-aligned timing of an unverified song */
  autoAlignReview?: AutoAlignReviewContext;
}

export const persistAdminReviewSong = async (target: AdminReviewSaveTarget, song: Song) => {
  await SongDao.storeAndPatchIndex(song);
  await shareSong(song.id, { admin: true });
  if (target.sharedSongId) {
    const autoAlign = await updateAdminUnverifiedSong(target.sharedSongId, song);
    if (autoAlign && target.autoAlignReview) {
      trackAutoAlignReview(target.sharedSongId, getAutoAlignReview(autoAlign, target.autoAlignReview, song));
    }
  } else {
    // The fix reaches the library with the nightly import, the next weekly run won't count older reports
    // By the reported id, as an artist or title fix gives the saved song a new one
    await deleteAdminSongQualityFlag(getAdminPassword(), parseSongVersionKey(target.key).songId, target.version);
  }
  markAdminSongVerified(target.key);
};

export const REMOVE_REPORTED_SONG_CONFIRMATION =
  'Remove this song from the library? It is deleted with the next song import.';

export const REMOVE_BUILT_IN_SONG_CONFIRMATION =
  'Remove this built-in song from the library? It is deleted with the next song import.';

/** Removes a song from the built-in library with the next song import (it imports only admin events). */
export const removeAdminBuiltInSong = async (songId: string, adminPassword = getAdminPassword()) => {
  await SongDao.deleteSong(songId);
  await unshareSong(songId, { removeBuiltIn: true, adminPassword });
};

/** Removes a reported song from the built-in library (on the next song import) and dismisses all its reports. */
export const removeAdminReportedSong = async (songId: string, adminPassword = getAdminPassword()) => {
  // The removal is only imported when signed with the right password, so check it before sending the event.
  // Reports are dismissed last, a failure leaves them in the queue to retry.
  await listAdminSongQualityFlags(adminPassword);
  await removeAdminBuiltInSong(songId, adminPassword);
  await deleteAdminSongQualityFlag(adminPassword, songId);
  await deleteAdminSongQualityFlag(adminPassword, songId, 'instrumental');
  markAdminSongVerified(songId);
};

export const REMOVE_INSTRUMENTAL_CONFIRMATION =
  "Remove this song's instrumental version? It is dropped with the next song import.";

/** Drops a song's instrumental video from the library (on the next song import) and dismisses its reports. */
export const removeAdminSongInstrumental = async (songId: string, adminPassword = getAdminPassword()) => {
  // From the catalogue, not a local copy, so a stale local edit doesn't overwrite the rest of the song
  const { instrumental: _instrumental, ...song } = convertTxtToSong(await fetchSongFile(songId));
  await putAdminCatalogChange(adminPassword, { songId, action: 'upsert', songTxt: convertSongToTxt(song) });
  await deleteAdminSongQualityFlag(adminPassword, songId, 'instrumental');
  markAdminSongVerified(getSongVersionKey(songId, 'instrumental'));
};

export const saveAdminReviewSongInBackground = (target: AdminReviewSaveTarget, song: Song) => {
  const sharedSongId = target.key;
  const label = `${song.artist} - ${song.title}`;

  pendingSaves.set(sharedSongId, { sharedSongId, label });
  failedSaves.delete(sharedSongId);
  publishSaves();

  // Saves of the same song must not overlap so the last edit wins in Cloudflare KV.
  const previousSave = saveChains.get(sharedSongId) ?? Promise.resolve();
  const currentSave: Promise<void> = previousSave
    .then(() => persistAdminReviewSong(target, song))
    .catch((error: unknown) => {
      failedSaves.set(sharedSongId, {
        sharedSongId,
        label,
        message: error instanceof Error ? error.message : 'unknown error',
      });
    })
    .finally(() => {
      // A newer save for the same song took over the chain - it owns the pending entry now.
      if (saveChains.get(sharedSongId) !== currentSave) return;

      saveChains.delete(sharedSongId);
      pendingSaves.delete(sharedSongId);
      publishSaves();
    });

  saveChains.set(sharedSongId, currentSave);

  return currentSave;
};

export const getPendingAdminUnverifiedSongSaveIds = () => [...pendingSaves.keys()];

export const dismissFailedAdminUnverifiedSongSave = (sharedSongId: string) => {
  if (!failedSaves.delete(sharedSongId)) return;

  publishSaves();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = () => snapshot;

export const useAdminUnverifiedSongSaves = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
