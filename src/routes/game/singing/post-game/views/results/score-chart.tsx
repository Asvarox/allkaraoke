import { useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import Box from '~/modules/elements/akui/primitives/box';
import { Typography } from '~/modules/elements/akui/primitives/typography';
import styles from '~/modules/game-engine/drawing/styles';
import { PerformanceTimeline } from '~/modules/game-engine/game-state/helpers/calculate-performance';
import { sumDetailedScore } from '~/modules/game-engine/game-state/helpers/calculate-score';
import { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import { PlayerScore } from '~/routes/game/singing/post-game/post-game-view';

interface Props {
  register: RegisterFunc;
  players: PlayerScore[];
  /** 0–1 through the song. The same value the leaderboard rows count up against. */
  progress: number;
  /** Co-op draws its one merged team line in white — there is no player to colour it after. */
  useColors?: boolean;
  /** Pixel height to take instead of the default. Online has no camera roll beside it, so the chart
   * is sized to the top two leaderboard rows rather than leaving the column half empty. */
  height?: number;
}

/** The chart is drawn in its own square space and stretched to whatever box it lands in;
 * `vector-effect: non-scaling-stroke` keeps the lines an even thickness through that stretch. */
const VIEWBOX = 100;
/** Keeps the flat start and the winning line's peak off the very edge of the box. */
const PADDING = 4;

const toY = (fraction: number) => VIEWBOX - PADDING - fraction * (VIEWBOX - PADDING * 2);

function performancePath(lines: PerformanceTimeline) {
  return lines
    .map((line) => `M${line.map(({ time, fraction }) => `${time * VIEWBOX},${toY(fraction)}`).join(' L')}`)
    .join(' ');
}

function scorePath(player: PlayerScore, highest: number) {
  const timeline = player.scoreTimeline;
  const scores =
    timeline && timeline.length > 1 ? timeline.map(sumDetailedScore) : [0, sumDetailedScore(player.detailedScore[0])];
  return scores
    .map((score, i) => `${i ? 'L' : 'M'}${(i / (scores.length - 1)) * VIEWBOX},${toY(score / highest)}`)
    .join(' ');
}

const chartViews = [
  { id: 'scores', label: 'Show scores', path: 'M5 17 L9 13 H12 L16 9 H18 L21 5' },
  { id: 'performance', label: 'Show performance', path: 'M5 14 L8 7 L12 16 L16 5 L19 13 L21 10' },
] as const;

function ScoreChart({ players, progress, useColors = true, height, register }: Props) {
  const [view, setView] = useState<(typeof chartViews)[number]['id']>('scores');
  const showPerformance = view === 'performance';
  const highest = Math.max(1, ...players.map((player) => sumDetailedScore(player.detailedScore[0])));
  const lines = players.map((player) => ({
    playerNumber: player.playerNumber,
    color: useColors ? styles.colors.players[player.playerNumber].text : 'white',
    path: showPerformance ? performancePath(player.performanceTimeline ?? []) : scorePath(player, highest),
  }));

  return (
    <Box
      className="h-32 min-h-32 w-full shrink-0 items-stretch justify-start gap-1 p-3 transition-[height] duration-300 md:h-36 2xl:h-48"
      style={height ? { height } : undefined}
      data-test="score-chart">
      <div className="flex items-center justify-between gap-2">
        <Typography as="div" className="text-inactive text-xs 2xl:text-sm">
          {showPerformance ? 'Player performance over time' : 'Player scores over time'}
        </Typography>
        {players.some((player) => player.performanceTimeline?.length) && (
          <div
            role="group"
            aria-label="Graph view"
            className="shadow-focusable flex shrink-0 rounded-xl bg-black/40 p-0.5">
            {chartViews.map(({ id, label, path }) => (
              <Button
                key={id}
                {...register(`chart-${id}`, () => setView(id), undefined, false, {
                  control: { type: 'button', label },
                })}
                aria-label={label}
                aria-pressed={view === id}
                title={label}
                size="mini"
                subtleFocused
                className="aria-pressed:bg-active! h-5 w-8 rounded-[10px] bg-transparent! px-0 shadow-none aria-pressed:text-black data-[focused=true]:outline-2 data-[focused=true]:outline-white">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round">
                  <path d="M2.5 4 V20.5 H22" strokeWidth={1.5} opacity={0.65} />
                  <path d={path} strokeWidth={2} />
                </svg>
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 gap-2">
        {showPerformance && (
          <div className="typography text-inactive flex flex-col items-end justify-between text-xs leading-none">
            <span>100%</span>
            <span>50%</span>
            <span>0%</span>
          </div>
        )}
        <svg
          viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
          preserveAspectRatio="none"
          className="h-full min-w-0 flex-1 overflow-visible"
          aria-hidden="true">
          {showPerformance &&
            [0, 0.25, 0.5, 0.75, 1].map((fraction) => (
              <line
                key={fraction}
                x1={0}
                x2={VIEWBOX}
                y1={toY(fraction)}
                y2={toY(fraction)}
                stroke="white"
                strokeOpacity={0.18}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          <g style={{ clipPath: `inset(0 ${(1 - progress) * 100}% 0 0) view-box` }}>
            {lines.map((line) => (
              <path
                key={line.playerNumber}
                d={line.path}
                fill="none"
                stroke={line.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        </svg>
      </div>
    </Box>
  );
}

export default ScoreChart;
