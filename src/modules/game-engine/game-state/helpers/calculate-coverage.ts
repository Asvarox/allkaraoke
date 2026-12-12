import { noPointsNoteTypes } from '~/consts';
import { milliseconds, NoteType, PlayerNote, SongTrack } from '~/interfaces';
import {
  calculateDetailedScoreData,
  noteTypesMultipliers,
} from '~/modules/game-engine/game-state/helpers/calculate-score';
import { ScoreTimeline, TimelineRange } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import getPlayerNoteDistance from '~/modules/game-engine/helpers/get-player-note-distance';
import isNotesSection from '~/modules/songs/utils/is-notes-section';

// Each line covers one uninterrupted stretch of vocals. Both axes are normalized to 0–1.
export type CoverageTimeline = { time: number; fraction: number }[][];

interface CoverageInterval {
  start: number;
  end: number;
  earned: number;
  possible: number;
}

export interface CoverageData {
  intervals: CoverageInterval[];
  startMs: milliseconds;
  durationMs: milliseconds;
}

interface Run {
  track: SongTrack;
  notes: PlayerNote[];
}

// Each active note contributes one possible beat per beat of time. Co-op adds active parts together.
function coverageIntervals(runs: Run[], { startBeat, endBeat }: TimelineRange) {
  const changes = new Map<number, { earned: number; possible: number }>();
  function change(beat: number, earned: number, possible: number) {
    const previous = changes.get(beat);
    changes.set(beat, { earned: (previous?.earned ?? 0) + earned, possible: (previous?.possible ?? 0) + possible });
  }

  for (const { track, notes } of runs) {
    for (const section of track.sections.filter(isNotesSection)) {
      for (const note of section.notes) {
        if (noPointsNoteTypes.includes(note.type)) continue;
        change(note.start, 0, 1);
        change(note.start + note.length, 0, -1);
      }
    }
    for (const note of notes) {
      if (noPointsNoteTypes.includes(note.note.type) || getPlayerNoteDistance(note) !== 0) continue;
      const start = Math.max(note.start, note.note.start);
      const end = Math.min(note.start + note.length, note.note.start + note.note.length);
      if (end <= start) continue;
      change(start, 1, 0);
      change(end, -1, 0);
    }
  }

  const intervals: CoverageInterval[] = [];
  const duration = endBeat - startBeat;
  let previous = startBeat;
  let earned = 0;
  let possible = 0;
  for (const [beat, delta] of [...changes].sort(([a], [b]) => a - b)) {
    const start = Math.max(0, (previous - startBeat) / duration);
    const end = Math.min(1, (beat - startBeat) / duration);
    if (end > start && possible > 0) intervals.push({ start, end, earned: Math.min(earned, possible), possible });
    earned += delta.earned;
    possible += delta.possible;
    previous = beat;
  }
  return intervals;
}

const fractionOf = (earned: number, possible: number) => Math.min(1, Math.max(0, earned / possible));

const WINDOW_MS = 12_000;
const SAMPLE_INTERVAL_MS = 2_500;

export function smoothCoverage({ intervals, durationMs }: CoverageData, visibleGap: number): CoverageTimeline {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return [];
  const radius = WINDOW_MS / (2 * durationMs);
  const step = SAMPLE_INTERVAL_MS / durationMs;
  const lines: CoverageTimeline = [];
  let first = 0;
  let lastInPhrase = -1;

  function point(time: number) {
    const left = time - radius;
    const right = time + radius;
    const weightAt = (position: number) => Math.max(0, 1 - Math.abs(position - time) / radius);
    while (intervals[first].end <= left) first++;

    let earned = 0;
    let possible = 0;
    for (let i = first; i <= lastInPhrase && intervals[i].start < right; i++) {
      const span = intervals[i];
      const start = Math.max(left, span.start);
      const end = Math.min(right, span.end);
      const middle = Math.max(start, Math.min(time, end));
      // Integrate each linear side of the triangle over the part covered by this interval.
      const weight =
        ((middle - start) * (weightAt(start) + weightAt(middle)) +
          (end - middle) * (weightAt(middle) + weightAt(end))) /
        2;
      earned += weight * span.earned;
      possible += weight * span.possible;
    }
    return { time, fraction: fractionOf(earned, possible) };
  }

  for (let i = 0; i < intervals.length; i++) {
    // Restrict the average to intervals on the same side of each visible break.
    if (i > lastInPhrase) {
      first = i;
      lastInPhrase = i;
      while (lastInPhrase + 1 < intervals.length) {
        const gap = intervals[lastInPhrase + 1].start - intervals[lastInPhrase].end;
        if (gap > 0 && gap >= visibleGap) break;
        lastInPhrase++;
      }
    }

    const start = intervals[i].start;
    while (intervals[i + 1]?.start === intervals[i].end) i++;
    const end = intervals[i].end;
    const line = [point(start)];
    for (let time = start + step; time < end; time += step) line.push(point(time));
    line.push(point(end));
    lines.push(line);
  }
  return lines;
}

export function calculateCoverage(runs: Run[], range: TimelineRange, beatLength: milliseconds): CoverageData {
  return {
    intervals: coverageIntervals(runs, range),
    startMs: range.startBeat * beatLength,
    durationMs: (range.endBeat - range.startBeat) * beatLength,
  };
}

const baseNoteTypes: readonly NoteType[] = ['normal', 'star', 'freestyle', 'rap', 'rapstar'];

// Recover credited beats from each note type's score change. Spread the estimate only across
// playable time in that sample, since the wire data cannot locate hits within it.
export function sampledCoverage(
  track: SongTrack,
  range: TimelineRange,
  timeline: ScoreTimeline,
  beatLength: milliseconds,
): CoverageData {
  const intervals = coverageIntervals([{ track, notes: [] }], range);
  const [pointsPerBeat] = calculateDetailedScoreData([], track);
  const count = timeline.length - 1;
  const spans: CoverageInterval[] = [];
  for (let i = 0; i < count; i++) {
    const parts = intervals
      .filter(({ start, end }) => start < (i + 1) / count && end > i / count)
      .map(({ start, end, possible }) => ({
        start: Math.max(start, i / count),
        end: Math.min(end, (i + 1) / count),
        possible,
      }));
    if (!parts.length) continue;
    const availableBeats =
      parts.reduce((sum, part) => sum + (part.end - part.start) * part.possible, 0) * (range.endBeat - range.startBeat);
    const creditedBeats = baseNoteTypes.reduce((sum, type) => {
      const points = timeline[i + 1][type] - timeline[i][type];
      return sum + Math.max(0, points) / (pointsPerBeat * noteTypesMultipliers[type]);
    }, 0);
    const fraction = fractionOf(creditedBeats, availableBeats);
    for (const part of parts) spans.push({ ...part, earned: fraction * part.possible });
  }
  return {
    intervals: spans,
    startMs: range.startBeat * beatLength,
    durationMs: (range.endBeat - range.startBeat) * beatLength,
  };
}
