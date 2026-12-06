import { getScoreCrossings } from './score-crossings';

const line = (...scores: number[]) => ({ scores, recorded: true });

describe('score chart crossings', () => {
  it('paints the current leader last on either side of an interpolated crossing', () => {
    const { spans, overtakes } = getScoreCrossings([line(0, 4, 6), line(0, 1, 9)]);

    expect(overtakes).toEqual([{ player: 1, time: 0.75, score: 5 }]);
    expect(spans.map((span) => span.map(({ player }) => player))).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(spans[0][1].points.at(-1)).toEqual({ time: 0.75, score: 5 });
    expect(spans[1][1].points[0]).toEqual({ time: 0.75, score: 5 });
  });

  it('marks a reversal after a tie without marking the start of the race or touches', () => {
    const { overtakes } = getScoreCrossings([line(0, 4, 5, 6, 7, 9), line(0, 1, 5, 5, 7, 11)]);

    expect(overtakes).toEqual([{ player: 1, time: 0.8, score: 7 }]);
  });

  it('marks a change of position behind the leader', () => {
    const { spans, overtakes } = getScoreCrossings([line(0, 6, 10), line(0, 4, 6), line(0, 1, 9)]);

    expect(overtakes).toEqual([{ player: 2, time: 0.75, score: 5 }]);
    expect(spans.map((span) => span.at(-1)?.player)).toEqual([0, 0]);
  });

  it('keeps fallback lines layered without presenting their crossings as recorded overtakes', () => {
    const { spans, overtakes } = getScoreCrossings([line(0, 4, 6), { scores: [0, 7], recorded: false }]);

    expect(spans.map((span) => span.at(-1)?.player)).toEqual([0, 1]);
    expect(overtakes).toEqual([]);
  });
});
