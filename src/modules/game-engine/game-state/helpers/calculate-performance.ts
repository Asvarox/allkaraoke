import { noPointsNoteTypes } from '~/consts';
import { milliseconds, Note, PlayerNote, SongTrack } from '~/interfaces';
import {
  calculateDetailedScoreData,
  countsToBeats,
  emptyDetailedScore,
  sumDetailedScore,
} from '~/modules/game-engine/game-state/helpers/calculate-score';
import { ScoreTimeline, TimelineRange } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import getPlayerNoteDistance from '~/modules/game-engine/helpers/get-player-note-distance';
import isNotesSection from '~/modules/songs/utils/is-notes-section';

// Each line covers one uninterrupted stretch of vocals. Both axes are normalized to 0–1.
export type PerformanceTimeline = { time: number; fraction: number }[][];

interface ScoringInterval {
  start: number;
  end: number;
  earned: number;
  possible: number;
}

export interface PerformanceData {
  intervals: ScoringInterval[];
  startMs: milliseconds;
  durationMs: milliseconds;
}

interface Run {
  track: SongTrack;
  notes: PlayerNote[];
}

function weight(type: Note['type'], perfect: boolean, vibrato: boolean) {
  const counts = { ...emptyDetailedScore(), [type]: 1, perfect: Number(perfect), vibrato: Number(vibrato) };
  return sumDetailedScore(countsToBeats(counts));
}

// Between note boundaries both rates are constant. Adding rates before dividing gives co-op
// the same per-track weighting as the team score, even when only one part is singing.
function scoringIntervals(runs: Run[], { startBeat, endBeat }: TimelineRange) {
  const changes = new Map<number, { earned: number; possible: number }>();
  function change(beat: number, earned: number, possible: number) {
    const previous = changes.get(beat);
    changes.set(beat, { earned: (previous?.earned ?? 0) + earned, possible: (previous?.possible ?? 0) + possible });
  }

  for (const { track, notes } of runs) {
    const [pointsPerBeat] = calculateDetailedScoreData([], track);
    if (!Number.isFinite(pointsPerBeat)) continue;

    for (const section of track.sections.filter(isNotesSection)) {
      for (const note of section.notes) {
        if (noPointsNoteTypes.includes(note.type)) continue;
        const possible = pointsPerBeat * weight(note.type, true, true);
        change(note.start, 0, possible);
        change(note.start + note.length, 0, -possible);
      }
    }
    for (const note of notes) {
      if (noPointsNoteTypes.includes(note.note.type) || getPlayerNoteDistance(note) !== 0) continue;
      const earned = pointsPerBeat * weight(note.note.type, note.isPerfect, note.vibrato);
      change(note.start, earned, 0);
      change(note.start + note.length, -earned, 0);
    }
  }

  const intervals: ScoringInterval[] = [];
  const duration = endBeat - startBeat;
  let previous = startBeat;
  let earned = 0;
  let possible = 0;
  for (const [beat, delta] of [...changes].sort(([a], [b]) => a - b)) {
    const start = Math.max(0, (previous - startBeat) / duration);
    const end = Math.min(1, (beat - startBeat) / duration);
    // Ignore floating-point residue when the last active note ends.
    if (end > start && possible > 1e-8) intervals.push({ start, end, earned, possible });
    earned += delta.earned;
    possible += delta.possible;
    previous = beat;
  }
  return intervals;
}

const fractionOf = (earned: number, possible: number) => Math.min(1, Math.max(0, earned / possible));

const WINDOW_MS = 12_000;
const SAMPLE_INTERVAL_MS = 2_500;

export function smoothPerformance({ intervals, durationMs }: PerformanceData, visibleGap: number): PerformanceTimeline {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return [];
  const radius = WINDOW_MS / (2 * durationMs);
  const step = SAMPLE_INTERVAL_MS / durationMs;
  const lines: PerformanceTimeline = [];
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

export function calculatePerformance(runs: Run[], range: TimelineRange, beatLength: milliseconds): PerformanceData {
  return {
    intervals: scoringIntervals(runs, range),
    startMs: range.startBeat * beatLength,
    durationMs: (range.endBeat - range.startBeat) * beatLength,
  };
}

// Online only shares cumulative samples. Average each score increase over the points available
// inside that sample, keeping the exact note boundaries so even short rests remain blank.
export function sampledPerformance(
  track: SongTrack,
  range: TimelineRange,
  timeline: ScoreTimeline,
  beatLength: milliseconds,
): PerformanceData {
  const intervals = scoringIntervals([{ track, notes: [] }], range);
  const totals = timeline.map(sumDetailedScore);
  const count = totals.length - 1;
  const spans: ScoringInterval[] = [];
  for (let i = 0; i < count; i++) {
    const parts = intervals
      .filter(({ start, end }) => start < (i + 1) / count && end > i / count)
      .map(({ start, end, possible }) => ({
        start: Math.max(start, i / count),
        end: Math.min(end, (i + 1) / count),
        possible,
      }));
    if (!parts.length) continue;
    const points = parts.reduce((sum, part) => sum + (part.end - part.start) * part.possible, 0);
    const fraction = fractionOf(totals[i + 1] - totals[i], points * (range.endBeat - range.startBeat));
    for (const part of parts) spans.push({ ...part, earned: fraction * part.possible });
  }
  return {
    intervals: spans,
    startMs: range.startBeat * beatLength,
    durationMs: (range.endBeat - range.startBeat) * beatLength,
  };
}
