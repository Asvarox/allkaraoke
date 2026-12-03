import {
  calculateCoverage as calculateCoverageData,
  sampledCoverage as sampledCoverageData,
  smoothCoverage,
} from '~/modules/game-engine/game-state/helpers/calculate-coverage';
import { calculateScoreTimeline } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import { generateNote, generatePlayerNote, generateSong } from '~/modules/utils/test-utils';

const calculateCoverage = (...args: Parameters<typeof calculateCoverageData>) =>
  smoothCoverage(calculateCoverageData(...args), 0.02);
const sampledCoverage = (...args: Parameters<typeof sampledCoverageData>) =>
  smoothCoverage(sampledCoverageData(...args), 0.02);

describe('note coverage over time', () => {
  const first = generateNote(10, 2);
  const last = generateNote(16, 2, { type: 'star' });
  const track = generateSong([[{ type: 'notes', start: 10, notes: [first, last] }]]).tracks[0];
  const range = { startBeat: 10, endBeat: 18 };
  const perfect = generatePlayerNote(first, 0, 0, 2, true, true);

  it('shows full credit and missed notes while leaving a gap across the instrumental', () => {
    const notes = [perfect, generatePlayerNote(last, 3, 0, 2)];
    const lines = calculateCoverage([{ track, notes }], range, 20_000);
    expect(lines).toHaveLength(2);
    expect(lines[0][0]).toEqual({ time: 0, fraction: 1 });
    expect(lines[0].at(-1)).toEqual({ time: 0.25, fraction: 1 });
    expect(lines[1][0]).toEqual({ time: 0.75, fraction: 0 });
    expect(lines[1].at(-1)).toEqual({ time: 1, fraction: 0 });
  });

  it('keeps missed openings and gives full coverage credit at the end of a golden note', () => {
    const notes = [generatePlayerNote(last, 0, 1, 1)];
    const lines = calculateCoverage([{ track, notes }], range, 20_000);
    expect(lines[0][0].fraction).toBe(0);
    expect(lines[1][0].fraction).toBe(0);
    expect(lines[1].at(-1)!.fraction).toBe(1);
  });

  it('averages rapid hits and misses by playable duration without drawing individual spikes', () => {
    const note = generateNote(0, 384);
    const sustained = generateSong([[{ type: 'notes', start: 0, notes: [note] }]]).tracks[0];
    const notes = Array.from({ length: 192 }, (_, i) => generatePlayerNote(note, 0, i * 2, 1, true, true));
    const [line] = calculateCoverage([{ track: sustained, notes }], { startBeat: 0, endBeat: 384 }, 5_000 / 12);
    expect(line.length).toBeLessThan(70);
    for (const point of line.slice(3, -3)) expect(point.fraction).toBeCloseTo(0.5);
  });

  it('weights nearby notes by time and excludes even a short breath from the average', () => {
    const normal = generateNote(0, 1);
    const star = generateNote(2, 1, { type: 'star' });
    const duet = generateSong([[{ type: 'notes', start: 0, notes: [normal, star] }]]).tracks[0];
    const notes = [generatePlayerNote(normal, 0, 0, 1, true, true)];
    const lines = calculateCoverage([{ track: duet, notes }], { startBeat: 0, endBeat: 256 }, 625);
    expect(lines).toHaveLength(2);
    expect(lines[0].at(-1)!.time).toBe(1 / 256);
    expect(lines[1][0].time).toBe(2 / 256);
    const normalWeight = 1 - 0.3125 / 6;
    const starWeight = 1 - 0.9375 / 6;
    expect(lines[0].at(-1)!.fraction).toBeCloseTo(normalWeight / (normalWeight + starWeight));
  });

  it('counts only active parts in co-op and shares credit when both can score', () => {
    const solo = generateSong([[{ type: 'notes', start: 10, notes: [first] }]]).tracks[0];
    const lines = calculateCoverage(
      [
        { track, notes: [perfect, generatePlayerNote(last, 0, 0, 2, true, true)] },
        { track: solo, notes: [] },
      ],
      range,
      20_000,
    );
    expect(lines[0][0].fraction).toBeCloseTo(0.5);
    expect(lines[1][0].fraction).toBeCloseTo(1);
  });

  it('only averages across a rest when the plot connects the phrases', () => {
    const notes = [perfect];
    const timeline = calculateScoreTimeline(notes, track, range, 8);
    for (const data of [
      calculateCoverageData([{ track, notes }], range, 1000),
      sampledCoverageData(track, range, timeline, 1000),
    ]) {
      const [before, after] = smoothCoverage(data, 0.5);
      expect(before.at(-1)!.fraction).toBe(1);
      expect(after[0].fraction).toBe(0);

      const [joinedBefore, joinedAfter] = smoothCoverage(data, 0.51);
      expect(joinedBefore.at(-1)!.fraction).toBeLessThan(1);
      expect(joinedAfter[0].fraction).toBeGreaterThan(0);
    }
  });

  it('preserves rests even inside one online sample and recovers coverage from its base scores', () => {
    const timeline = calculateScoreTimeline([perfect], track, range, 1);
    const lines = sampledCoverage(track, range, timeline, 20_000);
    expect(lines.map((line) => [line[0].time, line.at(-1)!.time])).toEqual([
      [0, 0.25],
      [0.75, 1],
    ]);
    for (const point of lines.flat()) expect(point.fraction).toBeCloseTo(0.5);
  });

  it.each(['freestyle', 'rap'] as const)('gives full credit for detected %s at any pitch', (type) => {
    const note = generateNote(0, 4, { type });
    const track = generateSong([[{ type: 'notes', start: 0, notes: [note] }]]).tracks[0];
    const notes = [generatePlayerNote(note, 3, 0, 4)];
    const range = { startBeat: 0, endBeat: 4 };
    const timeline = calculateScoreTimeline(notes, track, range, 4);
    for (const lines of [
      calculateCoverage([{ track, notes }], range, 1000),
      sampledCoverage(track, range, timeline, 1000),
    ]) {
      expect(lines).toHaveLength(1);
      for (const point of lines[0]) expect(point.fraction).toBeCloseTo(1);
    }
  });

  it('recovers mixed note coverage from rounded online scores without counting bonuses', () => {
    const freestyle = generateNote(0, 2, { type: 'freestyle' });
    const star = generateNote(2, 2, { type: 'star' });
    const track = generateSong([[{ type: 'notes', start: 0, notes: [freestyle, star] }]]).tracks[0];
    const range = { startBeat: 0, endBeat: 4 };
    const notes = [generatePlayerNote(freestyle, 0, 0, 2, true, true), generatePlayerNote(star, 0, 0, 1)];
    const timeline = calculateScoreTimeline(notes, track, range, 1).map((score) => ({
      ...score,
      freestyle: Math.round(score.freestyle),
      star: Math.round(score.star),
    }));

    for (const point of sampledCoverage(track, range, timeline, 1000).flat()) {
      expect(point.fraction).toBeCloseTo(0.75);
    }
  });

  it.each([120, 240, 360])('uses tapered twelve-second windows for a %i-second song', (duration) => {
    const note = generateNote(0, duration);
    const track = generateSong([[{ type: 'notes', start: 0, notes: [note] }]]).tracks[0];
    const notes = [generatePlayerNote(note, 0, 0, 10, true, true)];
    const range = { startBeat: 0, endBeat: duration };
    const [local] = calculateCoverage([{ track, notes }], range, 1000);
    const timeline = calculateScoreTimeline(notes, track, range, duration);
    const [online] = sampledCoverage(track, range, timeline, 1000);
    for (const line of [local, online]) {
      expect(line[1].time * duration).toBeCloseTo(2.5);
      expect(line[4].fraction).toBeCloseTo(0.5);
      expect(line[5].fraction).toBeCloseTo(49 / 288);
    }
  });

  it('shows zero when nobody sang and skips entirely silent online samples', () => {
    const timeline = calculateScoreTimeline([], track, range, 4);
    const lines = sampledCoverage(track, range, timeline, 20_000);
    expect(lines).toHaveLength(2);
    for (const point of lines.flat()) expect(point.fraction).toBe(0);
  });
});
