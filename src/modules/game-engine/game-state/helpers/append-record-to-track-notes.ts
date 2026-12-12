import { FrequencyRecord, PlayerNote, Section } from '~/interfaces';
import { appendFrequencyToPlayerNotes } from '~/modules/game-engine/game-state/helpers/append-frequency-to-player-notes';
import isNotesSection from '~/modules/songs/utils/is-notes-section';
import { getNoteAtBeat, getSectionIndexByBeat } from '~/modules/songs/utils/notes-selectors';

/** Scores one mic reading against the track. Shared by the live game and the history replay of a
 * recorded performance, so both turn the same readings into the same player notes. */
export function appendRecordToTrackNotes(
  playerNotes: PlayerNote[],
  record: FrequencyRecord,
  sections: Section[],
  beatLength: number,
  tolerance?: number,
) {
  const recordBeat = record.timestamp / beatLength;
  const recordSection = sections[getSectionIndexByBeat(sections, recordBeat)];

  if (!isNotesSection(recordSection)) return;

  const note = getNoteAtBeat(recordSection, recordBeat, 0) ?? getNoteAtBeat(recordSection, recordBeat, 0.5);
  if (note) appendFrequencyToPlayerNotes(playerNotes, record, note, beatLength, tolerance);
}
