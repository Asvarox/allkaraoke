import { MIDDLEA, SEMITONE } from '~/consts';
import { Note, NotesSection, PlayerNote } from '~/interfaces';
import { appendRecordToTrackNotes } from '~/modules/game-engine/game-state/helpers/append-record-to-track-notes';
import getPlayerNoteDistance from '~/modules/game-engine/helpers/get-player-note-distance';
import isNotesSection from '~/modules/songs/utils/is-notes-section';
import { getLastNoteEnd } from '~/modules/songs/utils/notes-selectors';

import { PerformanceRecording, RecordedSinger } from './performance-recording';

/** Share of a note that has to be sung on pitch for it to count as hit */
export const NOTE_HIT_THRESHOLD = 0.5;

export interface NoteResult {
  note: Note;
  /** Beats of the note sung on pitch */
  hitBeats: number;
  hit: boolean;
  perfect: boolean;
}

export interface LineResult {
  /** Position among the lines of the track */
  index: number;
  section: NotesSection;
  start: number;
  end: number;
  lyrics: string;
  notes: NoteResult[];
  /** On-pitch beats over all beats of the line, 0-1 */
  accuracy: number;
  missedNotes: number;
}

export interface SingerAnalysis {
  singer: RecordedSinger;
  playerNotes: PlayerNote[];
  lines: LineResult[];
  accuracy: number;
  notesHit: number;
  notesTotal: number;
  perfectNotes: number;
  /** Beats sung off pitch below (flat) or above (sharp) the note */
  flatBeats: number;
  sharpBeats: number;
}

export const frequencyToPitch = (frequency: number) => 12 * Math.log2(frequency / MIDDLEA) + SEMITONE;

/** Ms per beat of the chart the run was sung to */
export const getRecordingBeatLength = ({ song }: PerformanceRecording) => 60000 / song.bpm / song.bar;

/** Readings are timed against the video; the chart's beat 0 sits `gap` ms into it */
const chartTime = (recording: PerformanceRecording, videoTime: number) => videoTime - recording.song.gap;

/** Scores the recorded readings again, the same way the game did while they were sung */
export function rescorePlayerNotes(recording: PerformanceRecording, singer: RecordedSinger) {
  const { sections } = recording.tracks[singer.trackIndex];
  const beatLength = getRecordingBeatLength(recording);
  const playerNotes: PlayerNote[] = [];

  for (let i = 0; i < singer.timestamps.length; i++) {
    appendRecordToTrackNotes(
      playerNotes,
      { timestamp: chartTime(recording, singer.timestamps[i]), frequency: singer.frequencies[i] },
      sections,
      beatLength,
      recording.setup.tolerance,
    );
  }

  return playerNotes;
}

export function analyseSinger(recording: PerformanceRecording, singer: RecordedSinger): SingerAnalysis {
  const playerNotes = rescorePlayerNotes(recording, singer);
  const playerNotesByNote = new Map<Note, PlayerNote[]>();
  for (const playerNote of playerNotes) {
    playerNotesByNote.set(playerNote.note, [...(playerNotesByNote.get(playerNote.note) ?? []), playerNote]);
  }

  let flatBeats = 0;
  let sharpBeats = 0;
  for (const playerNote of playerNotes) {
    const distance = getPlayerNoteDistance(playerNote);
    if (distance < 0) flatBeats += playerNote.length;
    if (distance > 0) sharpBeats += playerNote.length;
  }

  const lines = recording.tracks[singer.trackIndex].sections.filter(isNotesSection).map((section, index) => {
    const notes = section.notes.map((note): NoteResult => {
      const sung = playerNotesByNote.get(note) ?? [];
      const onPitch = sung.filter((playerNote) => getPlayerNoteDistance(playerNote) === 0);
      const hitBeats = Math.min(
        note.length,
        onPitch.reduce((sum, playerNote) => sum + playerNote.length, 0),
      );

      return {
        note,
        hitBeats,
        hit: note.length > 0 ? hitBeats / note.length >= NOTE_HIT_THRESHOLD : onPitch.length > 0,
        perfect: onPitch.some((playerNote) => playerNote.isPerfect),
      };
    });
    const totalBeats = section.notes.reduce((sum, note) => sum + note.length, 0);

    return {
      index,
      section,
      start: section.notes[0]?.start ?? section.start,
      end: section.notes.length ? getLastNoteEnd(section) : section.start,
      lyrics: section.notes
        .map((note) => note.lyrics.replaceAll('~', ''))
        .join('')
        .trim(),
      notes,
      accuracy: totalBeats > 0 ? notes.reduce((sum, result) => sum + result.hitBeats, 0) / totalBeats : 0,
      missedNotes: notes.filter((result) => !result.hit).length,
    } satisfies LineResult;
  });

  const allNotes = lines.flatMap((line) => line.notes);
  const totalBeats = allNotes.reduce((sum, result) => sum + result.note.length, 0);

  return {
    singer,
    playerNotes,
    lines,
    accuracy: totalBeats > 0 ? allNotes.reduce((sum, result) => sum + result.hitBeats, 0) / totalBeats : 0,
    notesHit: allNotes.filter((result) => result.hit).length,
    notesTotal: allNotes.length,
    perfectNotes: allNotes.filter((result) => result.perfect).length,
    flatBeats,
    sharpBeats,
  };
}

export interface ReplayPoint {
  beat: number;
  /** Fractional MIDI pitch, moved by whole octaves to the note it's sung against */
  pitch: number;
}

/**
 * The readings that fall within `[startBeat, endBeat]`, ready to draw over the line's notes. The
 * game doesn't care which octave is sung, so each reading is shown in the octave of the note it
 * was sung against (or the nearest note in time, between notes), not where the voice really was.
 */
export function getReplayPoints(
  recording: PerformanceRecording,
  singer: RecordedSinger,
  notes: Note[],
  startBeat: number,
  endBeat: number,
): ReplayPoint[] {
  if (!notes.length) return [];
  const beatLength = getRecordingBeatLength(recording);
  const points: ReplayPoint[] = [];

  for (let i = 0; i < singer.timestamps.length; i++) {
    const beat = chartTime(recording, singer.timestamps[i]) / beatLength;
    if (beat < startBeat || beat > endBeat) continue;

    const target = nearestNote(notes, beat);
    const pitch = frequencyToPitch(singer.frequencies[i]);
    points.push({ beat, pitch: pitch + 12 * Math.round((target.pitch - pitch) / 12) });
  }

  return points;
}

const distanceToNote = (note: Note, beat: number) =>
  beat < note.start ? note.start - beat : Math.max(0, beat - (note.start + note.length));

function nearestNote(notes: Note[], beat: number) {
  let nearest = notes[0];
  for (const note of notes) {
    if (distanceToNote(note, beat) < distanceToNote(nearest, beat)) nearest = note;
  }
  return nearest;
}
