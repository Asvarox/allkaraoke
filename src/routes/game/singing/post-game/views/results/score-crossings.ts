interface ScoreLine {
  scores: number[];
  recorded: boolean;
}

interface ScorePoint {
  time: number;
  score: number;
}

const SCORE_EPSILON = 1e-7;
const compareScores = (difference: number) => (Math.abs(difference) <= SCORE_EPSILON ? 0 : difference);

function scoreAt({ scores }: ScoreLine, time: number) {
  const index = time * (scores.length - 1);
  const left = Math.floor(index);
  return scores[left] + (scores[Math.min(left + 1, scores.length - 1)] - scores[left]) * (index - left);
}

export function getScoreCrossings(lines: ScoreLine[]) {
  const sampleTimes = [...new Set(lines.flatMap(({ scores }) => scores.map((_, i) => i / (scores.length - 1))))].sort(
    (a, b) => a - b,
  );
  const pairs = lines.flatMap((_, a) => lines.slice(a + 1).map((_, i) => ({ a, b: a + i + 1, previousSign: 0 })));
  const spans: { player: number; points: ScorePoint[] }[][] = [];
  const overtakes: (ScorePoint & { player: number })[] = [];
  let order = lines.map((_, player) => player);

  for (let i = 1; i < sampleTimes.length; i++) {
    const start = sampleTimes[i - 1];
    const end = sampleTimes[i];
    const from = lines.map((line) => scoreAt(line, start));
    const to = lines.map((line) => scoreAt(line, end));
    const cuts = new Set([start, end]);
    const scoreBetween = (player: number, time: number) =>
      from[player] + (to[player] - from[player]) * ((time - start) / (end - start));

    for (const pair of pairs) {
      const { a, b, previousSign } = pair;
      const left = compareScores(from[a] - from[b]);
      const right = compareScores(to[a] - to[b]);
      const sign = Math.sign(right);

      if (sign && (Math.sign(left) || previousSign) === -sign) {
        const time = start + (end - start) * (left / (left - right));
        cuts.add(time);
        // A straight fallback from zero to the final score cannot establish an actual overtake.
        if (lines[a].recorded && lines[b].recorded) {
          overtakes.push({ time, score: scoreBetween(a, time), player: sign > 0 ? a : b });
        }
      }

      pair.previousSign = sign || Math.sign(left) || previousSign;
    }

    const times = [...cuts].sort((a, b) => a - b);
    for (let j = 1; j < times.length; j++) {
      const left = times[j - 1];
      const right = times[j];
      const mid = (left + right) / 2;
      // Draw lowest to highest. A stable sort keeps the previous order while scores are tied.
      order = [...order].sort((a, b) => compareScores(scoreBetween(a, mid) - scoreBetween(b, mid)));
      const previous = spans.at(-1);
      if (previous && previous.every(({ player }, index) => player === order[index])) {
        previous.forEach(({ player, points }) => points.push({ time: right, score: scoreBetween(player, right) }));
      } else {
        spans.push(
          order.map((player) => ({
            player,
            points: [left, right].map((time) => ({ time, score: scoreBetween(player, time) })),
          })),
        );
      }
    }
  }

  return { spans, overtakes };
}
