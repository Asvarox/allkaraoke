import {
  calculatePerformance as calculatePerformanceData,
  sampledPerformance as sampledPerformanceData,
  smoothPerformance,
} from '~/modules/game-engine/game-state/helpers/calculate-performance';
import { calculateScoreTimeline } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import { generateNote, generatePlayerNote, generateSong } from '~/modules/utils/test-utils';

const calculatePerformance = (...args: Parameters<typeof calculatePerformanceData>) =>
  smoothPerformance(calculatePerformanceData(...args), 0.02);
const sampledPerformance = (...args: Parameters<typeof sampledPerformanceData>) =>
  smoothPerformance(sampledPerformanceData(...args), 0.02);

describe('performance over time', () => {
  const first = generateNote(10, 2);
  const last = generateNote(16, 2, { type: 'star' });
  const track = generateSong([[{ type: 'notes', start: 10, notes: [first, last] }]]).tracks[0];
  const range = { startBeat: 10, endBeat: 18 };
  const perfect = generatePlayerNote(first, 0, 0, 2, true, true);

  it('shows full credit and missed notes while leaving a gap across the instrumental', () => {
    const notes = [perfect, generatePlayerNote(last, 3, 0, 2)];
    const lines = calculatePerformance([{ track, notes }], range, 20_000);
    expect(lines).toHaveLength(2);
    expect(lines[0][0]).toEqual({ time: 0, fraction: 1 });
    expect(lines[0].at(-1)).toEqual({ time: 0.25, fraction: 1 });
    expect(lines[1][0]).toEqual({ time: 0.75, fraction: 0 });
    expect(lines[1].at(-1)).toEqual({ time: 1, fraction: 0 });
  });

  it('keeps missed openings and weights partial credit against the star and bonus points', () => {
    const notes = [generatePlayerNote(last, 0, 1, 1)];
    const lines = calculatePerformance([{ track, notes }], range, 20_000);
    expect(lines[0][0].fraction).toBe(0);
    expect(lines[1][0].fraction).toBe(0);
    expect(lines[1].at(-1)!.fraction).toBeCloseTo(2 / 2.75);
  });

  it('averages rapid hits and misses by available points without drawing individual spikes', () => {
    const note = generateNote(0, 384);
    const sustained = generateSong([[{ type: 'notes', start: 0, notes: [note] }]]).tracks[0];
    const notes = Array.from({ length: 192 }, (_, i) => generatePlayerNote(note, 0, i * 2, 1, true, true));
    const [line] = calculatePerformance([{ track: sustained, notes }], { startBeat: 0, endBeat: 384 }, 5_000 / 12);
    expect(line.length).toBeLessThan(70);
    for (const point of line.slice(3, -3)) expect(point.fraction).toBeCloseTo(0.5);
  });

  it('weights nearby notes by their value and excludes even a short breath from the average', () => {
    const normal = generateNote(0, 1);
    const star = generateNote(2, 1, { type: 'star' });
    const duet = generateSong([[{ type: 'notes', start: 0, notes: [normal, star] }]]).tracks[0];
    const notes = [generatePlayerNote(normal, 0, 0, 1, true, true)];
    const lines = calculatePerformance([{ track: duet, notes }], { startBeat: 0, endBeat: 256 }, 625);
    expect(lines).toHaveLength(2);
    expect(lines[0].at(-1)!.time).toBe(1 / 256);
    expect(lines[1][0].time).toBe(2 / 256);
    const normalWeight = 1.75 * (1 - 0.3125 / 6);
    const starWeight = 2.75 * (1 - 0.9375 / 6);
    expect(lines[0].at(-1)!.fraction).toBeCloseTo(normalWeight / (normalWeight + starWeight));
  });

  it('counts only active parts in co-op and shares credit when both can score', () => {
    const solo = generateSong([[{ type: 'notes', start: 10, notes: [first] }]]).tracks[0];
    const lines = calculatePerformance(
      [
        { track, notes: [perfect, generatePlayerNote(last, 0, 0, 2, true, true)] },
        { track: solo, notes: [] },
      ],
      range,
      20_000,
    );
    expect(lines[0][0].fraction).toBeCloseTo(1.75 / (1.75 + 4.5));
    expect(lines[1][0].fraction).toBeCloseTo(1);
  });

  it('only averages across a rest when the plot connects the phrases', () => {
    const notes = [perfect];
    const timeline = calculateScoreTimeline(notes, track, range, 8);
    for (const data of [
      calculatePerformanceData([{ track, notes }], range, 1000),
      sampledPerformanceData(track, range, timeline, 1000),
    ]) {
      const [before, after] = smoothPerformance(data, 0.5);
      expect(before.at(-1)!.fraction).toBe(1);
      expect(after[0].fraction).toBe(0);

      const [joinedBefore, joinedAfter] = smoothPerformance(data, 0.51);
      expect(joinedBefore.at(-1)!.fraction).toBeLessThan(1);
      expect(joinedAfter[0].fraction).toBeGreaterThan(0);
    }
  });

  it('preserves rests even inside one online sample and uses its weighted score increase', () => {
    const timeline = calculateScoreTimeline([perfect], track, range, 1);
    const lines = sampledPerformance(track, range, timeline, 20_000);
    expect(lines.map((line) => [line[0].time, line.at(-1)!.time])).toEqual([
      [0, 0.25],
      [0.75, 1],
    ]);
    for (const point of lines.flat()) expect(point.fraction).toBeCloseTo(1.75 / 4.5);
  });

  it.each([120, 240, 360])('uses tapered twelve-second windows for a %i-second song', (duration) => {
    const note = generateNote(0, duration);
    const track = generateSong([[{ type: 'notes', start: 0, notes: [note] }]]).tracks[0];
    const notes = [generatePlayerNote(note, 0, 0, 10, true, true)];
    const range = { startBeat: 0, endBeat: duration };
    const [local] = calculatePerformance([{ track, notes }], range, 1000);
    const timeline = calculateScoreTimeline(notes, track, range, duration);
    const [online] = sampledPerformance(track, range, timeline, 1000);
    for (const line of [local, online]) {
      expect(line[1].time * duration).toBeCloseTo(2.5);
      expect(line[4].fraction).toBeCloseTo(0.5);
      expect(line[5].fraction).toBeCloseTo(49 / 288);
    }
  });

  it('shows zero when nobody sang and skips entirely silent online samples', () => {
    const timeline = calculateScoreTimeline([], track, range, 4);
    const lines = sampledPerformance(track, range, timeline, 20_000);
    expect(lines).toHaveLength(2);
    for (const point of lines.flat()) expect(point.fraction).toBe(0);
  });
});
