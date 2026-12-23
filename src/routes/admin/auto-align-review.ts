import posthog from 'posthog-js';

import { Song } from '~/interfaces';
import { SongAutoAlignment, SongTiming } from '~/modules/songs/unverified-songs/types';
import convertSongToTxt from '~/modules/songs/utils/convert-song-to-txt';
import getSongTiming from '~/modules/songs/utils/get-song-timing';
import isNotesSection from '~/modules/songs/utils/is-notes-section';

import { AdminReviewSong } from './unverified-songs-admin-api';

// Rounding while a song is processed moves notes by a few ms; the editor's smallest step is 50 ms
const SAME_TIMING_MS = 10;

/**
 * What became of the auto-alignment:
 * - kept: saved as the script left it (also when it changed nothing, see `applied`)
 * - adjusted: the admin moved it further
 * - dismissed: back to the submitted timing
 * - dismissed-adjusted: reverted, then synced by hand
 * - video-changed: synced to another video, so the timings can't be compared
 * - deleted: the song was removed from the queue
 */
type AutoAlignOutcome = 'kept' | 'adjusted' | 'dismissed' | 'dismissed-adjusted' | 'video-changed' | 'deleted';

const signed = (value: number) => `${value > 0 ? '+' : ''}${Math.round(value)}`;

export const describeAutoAlignment = ({ submitted, aligned }: SongAutoAlignment) => {
  if (!aligned) return null;

  const start = aligned.firstNoteMs - submitted.firstNoteMs;
  const end = aligned.lastNoteMs - submitted.lastNoteMs;

  return aligned.bpm === submitted.bpm
    ? `lyrics moved by ${signed(start)} ms`
    : `lyrics moved by ${signed(start)} ms at the start and ${signed(end)} ms at the end, ` +
        `BPM ${+submitted.bpm.toFixed(3)} -> ${+aligned.bpm.toFixed(3)}`;
};

const isSameTiming = (first: SongTiming, second: SongTiming) =>
  Math.abs(first.firstNoteMs - second.firstNoteMs) <= SAME_TIMING_MS &&
  Math.abs(first.lastNoteMs - second.lastNoteMs) <= SAME_TIMING_MS;

/** Whether the song is the version the script left. One opened before the script got to it has the submitted timing. */
export const isAlignedVersion = ({ submitted, aligned }: SongAutoAlignment, song: Song) =>
  isSameTiming(getSongTiming(song), aligned ?? submitted);

/** Every note's beat counted from the first one, which only editing the verses changes */
const getNoteBeats = (song: Song) => {
  const beats = song.tracks.flatMap((track) =>
    track.sections.filter(isNotesSection).flatMap(({ notes }) => notes.map(({ start }) => start)),
  );
  const firstBeat = Math.min(...beats);

  return beats.map((beat) => beat - firstBeat).join();
};

const timingProperties = (name: string, timing?: SongTiming) =>
  timing && {
    [`${name}Bpm`]: timing.bpm,
    [`${name}FirstNoteMs`]: Math.round(timing.firstNoteMs),
    [`${name}LastNoteMs`]: Math.round(timing.lastNoteMs),
  };

const differenceProperties = (name: string, final: SongTiming, base?: SongTiming) =>
  base && {
    [`${name}FirstNoteMs`]: Math.round(final.firstNoteMs - base.firstNoteMs),
    [`${name}LastNoteMs`]: Math.round(final.lastNoteMs - base.lastNoteMs),
  };

const autoAlignProperties = ({ version, verdict, checkedAt, submitted, aligned }: SongAutoAlignment) => ({
  version,
  verdict,
  checkedAt,
  applied: !!aligned,
  ...timingProperties('submitted', submitted),
  ...timingProperties('aligned', aligned),
});

export interface AutoAlignReviewContext {
  /** The song as the admin opened it */
  openedSong: Song;
  /** The admin used the revert button of the sync step */
  isReverted: boolean;
}

export const getAutoAlignReview = (
  autoAlign: SongAutoAlignment,
  { openedSong, isReverted }: AutoAlignReviewContext,
  savedSong: Song,
) => {
  const { submitted, aligned } = autoAlign;
  const final = getSongTiming(savedSong);
  const versesEdited = getNoteBeats(openedSong) !== getNoteBeats(savedSong);

  const getOutcome = (): AutoAlignOutcome => {
    if (openedSong.video !== savedSong.video) return 'video-changed';
    if (!versesEdited && isSameTiming(final, aligned ?? submitted)) return 'kept';
    if (!versesEdited && isSameTiming(final, submitted)) return 'dismissed';
    return isReverted ? 'dismissed-adjusted' : 'adjusted';
  };

  return {
    ...autoAlignProperties(autoAlign),
    outcome: getOutcome(),
    songId: savedSong.id,
    videoId: savedSong.video,
    versesEdited,
    // False when the script aligned the song after the admin had opened it
    alignmentSeen: isAlignedVersion(autoAlign, openedSong),
    ...timingProperties('final', final),
    ...differenceProperties('changeFromSubmitted', final, submitted),
    ...differenceProperties('changeFromAligned', final, aligned),
    // To run later versions of the script on the song and compare them with the admin's sync
    song: convertSongToTxt(savedSong),
  };
};

const REVIEW_EVENT = 'review-auto-aligned-song';

export const trackAutoAlignReview = (sharedSongId: string, review: ReturnType<typeof getAutoAlignReview>) => {
  posthog.capture(REVIEW_EVENT, { sharedSongId, ...review });
};

/** `autoAlign` is the deleted song's, as the listed one may be from before the script got to it */
export const trackAutoAlignedSongDeleted = (
  song: Pick<AdminReviewSong, 'sharedSongId' | 'songId' | 'videoId'>,
  autoAlign?: SongAutoAlignment,
) => {
  if (!autoAlign || !song.sharedSongId) return;

  posthog.capture(REVIEW_EVENT, {
    sharedSongId: song.sharedSongId,
    songId: song.songId,
    videoId: song.videoId,
    ...autoAlignProperties(autoAlign),
    outcome: 'deleted' satisfies AutoAlignOutcome,
  });
};
