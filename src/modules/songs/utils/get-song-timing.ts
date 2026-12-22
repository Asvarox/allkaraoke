import { Song } from '~/interfaces';
import beatToMs from '~/modules/game-engine/game-state/helpers/beat-to-ms';
import { SongTiming } from '~/modules/songs/unverified-songs/types';
import getSongFirstNoteMs from '~/modules/songs/utils/get-song-first-note-ms';
import isNotesSection from '~/modules/songs/utils/is-notes-section';

/** The gap alone can't be compared between copies of a song: processing it moves the notes and the gap together */
export default function getSongTiming(song: Song): SongTiming {
  const lastNote = Math.max(
    ...song.tracks.flatMap((track) =>
      track.sections.filter(isNotesSection).flatMap(({ notes }) => notes.map(({ start }) => start)),
    ),
  );

  return { bpm: song.bpm, firstNoteMs: getSongFirstNoteMs(song), lastNoteMs: beatToMs(lastNote, song) + song.gap };
}
