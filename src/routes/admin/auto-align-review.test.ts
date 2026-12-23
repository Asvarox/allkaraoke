import posthog from 'posthog-js';

import { Song } from '~/interfaces';
import { SongAutoAlignment } from '~/modules/songs/unverified-songs/types';
import getSongTiming from '~/modules/songs/utils/get-song-timing';
import isNotesSection from '~/modules/songs/utils/is-notes-section';
import { processSong } from '~/modules/songs/utils/process-song/process-song';
import { mulitrack } from '~/modules/songs/utils/song-fixture';

import {
  describeAutoAlignment,
  getAutoAlignReview,
  isAlignedVersion,
  trackAutoAlignedSongDeleted,
} from './auto-align-review';

const submittedSong: Song = { ...mulitrack, gap: 5000 };
const alignedSong: Song = { ...submittedSong, gap: 5200, bpm: 351 };
const openedSong = processSong(alignedSong);

const autoAlign: SongAutoAlignment = {
  version: '1',
  verdict: 'bpm',
  checkedAt: 1,
  submitted: getSongTiming(submittedSong),
  aligned: getSongTiming(alignedSong),
};

const review = (savedSong: Song, isReverted = false, alignment = autoAlign, opened = openedSong) =>
  getAutoAlignReview(alignment, { openedSong: opened, isReverted }, savedSong);

const moveLastVerse = (song: Song): Song => ({
  ...song,
  tracks: song.tracks.map((track) => ({
    ...track,
    sections: track.sections.map((section, index) =>
      isNotesSection(section) && index === track.sections.length - 1
        ? { ...section, notes: section.notes.map((note) => ({ ...note, start: note.start + 40 })) }
        : section,
    ),
  })),
});

describe('getAutoAlignReview', () => {
  it('counts a song saved as opened as kept, although processing moved its gap', () => {
    expect(openedSong.gap).not.toBe(alignedSong.gap);
    expect(review(openedSong)).toMatchObject({ outcome: 'kept', applied: true, alignmentSeen: true });
  });

  it('reports what the admin changed, against both timings', () => {
    expect(review({ ...openedSong, gap: openedSong.gap - 150 })).toMatchObject({
      outcome: 'adjusted',
      changeFromAlignedFirstNoteMs: expect.closeTo(-150, -1),
      changeFromAlignedLastNoteMs: expect.closeTo(-150, -1),
      changeFromSubmittedFirstNoteMs: expect.closeTo(50, -1),
    });
  });

  it('tells reverted songs from ones synced by hand after the revert', () => {
    const reverted = processSong(submittedSong);

    expect(review(reverted, true)).toMatchObject({ outcome: 'dismissed' });
    expect(review({ ...reverted, gap: reverted.gap - 500 }, true)).toMatchObject({
      outcome: 'dismissed-adjusted',
      changeFromSubmittedFirstNoteMs: expect.closeTo(-500, -1),
    });
  });

  it('counts edited verses as adjusted', () => {
    expect(review(moveLastVerse(openedSong))).toMatchObject({ outcome: 'adjusted', versesEdited: true });
  });

  it("doesn't compare timings across videos", () => {
    expect(review({ ...openedSong, video: 'anotherVideo' })).toMatchObject({ outcome: 'video-changed' });
  });

  it('tracks songs the script left alone, to find the ones it should have changed', () => {
    const unaligned = { ...autoAlign, verdict: 'in sync' as const, aligned: undefined };
    const opened = processSong(submittedSong);

    expect(review(opened, false, unaligned, opened)).toMatchObject({ outcome: 'kept', applied: false });
    expect(review({ ...opened, gap: opened.gap + 300 }, false, unaligned, opened)).toMatchObject({
      outcome: 'adjusted',
      applied: false,
      changeFromSubmittedFirstNoteMs: expect.closeTo(300, -1),
    });
  });

  it('marks songs aligned after the admin had opened them', () => {
    expect(review(processSong(submittedSong), false, autoAlign, processSong(submittedSong))).toMatchObject({
      alignmentSeen: false,
    });
  });
});

describe('isAlignedVersion', () => {
  it('tells the aligned song from the one opened before the script got to it', () => {
    expect(isAlignedVersion(autoAlign, openedSong)).toBe(true);
    expect(isAlignedVersion(autoAlign, processSong(submittedSong))).toBe(false);
  });
});

describe('trackAutoAlignedSongDeleted', () => {
  const song = { sharedSongId: 'shared-1', songId: 'song-1', videoId: 'video-1' };

  it('reports the alignment of the deleted song', () => {
    const capture = vi.spyOn(posthog, 'capture').mockReturnValue(undefined);

    trackAutoAlignedSongDeleted(song, autoAlign);

    expect(capture).toHaveBeenCalledExactlyOnceWith(
      'review-auto-aligned-song',
      expect.objectContaining({ ...song, outcome: 'deleted', checkedAt: autoAlign.checkedAt }),
    );
    capture.mockRestore();
  });

  it("reports nothing for a song the script didn't get to", () => {
    const capture = vi.spyOn(posthog, 'capture').mockReturnValue(undefined);

    trackAutoAlignedSongDeleted(song, undefined);

    expect(capture).not.toHaveBeenCalled();
    capture.mockRestore();
  });
});

describe('describeAutoAlignment', () => {
  it('gives the shift, and the BPM when it changed', () => {
    const { submitted } = autoAlign;
    const shifted = { ...submitted, firstNoteMs: submitted.firstNoteMs - 120, lastNoteMs: submitted.lastNoteMs - 120 };

    expect(describeAutoAlignment({ ...autoAlign, aligned: shifted })).toBe('lyrics moved by -120 ms');
    expect(describeAutoAlignment(autoAlign)).toContain('BPM 350 -> 351');
    expect(describeAutoAlignment({ ...autoAlign, aligned: undefined })).toBeNull();
  });
});
