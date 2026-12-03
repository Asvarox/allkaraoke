import { useLayoutEffect, useRef, useState } from 'react';

import { Song } from '~/interfaces';
import { Button } from '~/modules/elements/akui/button';
import Box from '~/modules/elements/akui/primitives/box';
import { Typography } from '~/modules/elements/akui/primitives/typography';
import styles from '~/modules/game-engine/drawing/styles';
import { PerformanceTimeline, smoothPerformance } from '~/modules/game-engine/game-state/helpers/calculate-performance';
import { sumDetailedScore } from '~/modules/game-engine/game-state/helpers/calculate-score';
import { TimelineRange } from '~/modules/game-engine/game-state/helpers/calculate-score-timeline';
import { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import { PlayerScore } from '~/routes/game/singing/post-game/post-game-view';

import { getScoreCrossings } from './score-crossings';

interface Props {
  register: RegisterFunc;
  players: PlayerScore[];
  defaultToPerformance: boolean;
  /** 0–1 through the song. The same value the leaderboard rows count up against. */
  progress: number;
  song: Song;
  scoreRange: TimelineRange;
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
const MIN_VISIBLE_GAP_PX = 8;
const TIME_TICKS = [0, 1 / 3, 2 / 3, 1];
const GRID_LINES = [0, 0.25, 0.5, 0.75, 1];

const toY = (fraction: number) => VIEWBOX - PADDING - fraction * (VIEWBOX - PADDING * 2);

function formatPlaybackTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

type PerformancePoint = PerformanceTimeline[number][number];
const toCoordinates = ({ time, fraction }: PerformancePoint) => `${time * VIEWBOX},${toY(fraction)}`;

function performanceCurve(segment: PerformancePoint[]) {
  const slopes = segment.slice(1).map((end, i) => {
    const start = segment[i];
    return (end.fraction - start.fraction) / (end.time - start.time);
  });
  const tangents = segment.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i];
    const after = slopes[i] ?? before;
    if (Math.sign(before) !== Math.sign(after)) return 0;
    // Keep the control points ordered between the samples to avoid overshooting peaks and dips.
    return Math.sign(before) * Math.min(Math.abs(before), Math.abs(after));
  });

  return segment.slice(1).map((end, i) => {
    const start = segment[i];
    const third = (end.time - start.time) / 3;
    const firstControl = { time: start.time + third, fraction: start.fraction + third * tangents[i] };
    const secondControl = { time: end.time - third, fraction: end.fraction - third * tangents[i + 1] };
    return `C${toCoordinates(firstControl)} ${toCoordinates(secondControl)} ${toCoordinates(end)}`;
  });
}

function performancePaths(segments: PerformanceTimeline, visibleGap: number, progress: number) {
  const path: string[] = [];
  const endpoints: string[] = [];
  let previousEnd: PerformancePoint | undefined;

  const markEndpoint = (point: PerformancePoint) => {
    if (point.time <= progress) endpoints.push(`M${toCoordinates(point)} h0`);
  };

  for (const segment of segments) {
    const start = segment[0];
    if (!start) continue;

    const bridge = previousEnd && start.time - previousEnd.time < visibleGap;
    if (!bridge) {
      if (previousEnd) markEndpoint(previousEnd);
      markEndpoint(start);
    }

    path.push(`${bridge ? 'L' : 'M'}${toCoordinates(start)}`, ...performanceCurve(segment));
    previousEnd = segment[segment.length - 1];
  }
  if (previousEnd) markEndpoint(previousEnd);

  return { path: path.join(' '), endpoints: endpoints.join(' ') };
}

const chartViews = [
  { id: 'scores', label: 'Show scores', path: 'M5 17 L9 13 H12 L16 9 H18 L21 5' },
  { id: 'performance', label: 'Show performance', path: 'M5 14 L8 7 L12 16 L16 5 L19 13 L21 10' },
] as const;

function ScoreChart({
  players,
  defaultToPerformance,
  progress,
  song,
  scoreRange,
  useColors = true,
  height,
  register,
}: Props) {
  const [selectedView, setView] = useState<(typeof chartViews)[number]['id']>();
  const plotRef = useRef<SVGSVGElement>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const performanceRange = players.find((player) => player.performanceData?.intervals.length)?.performanceData;
  const defaultView = defaultToPerformance ? 'performance' : 'scores';
  const view = performanceRange ? (selectedView ?? defaultView) : 'scores';
  const showPerformance = view === 'performance';
  const beatLength = getSongBeatLength(song);
  const timeRange =
    showPerformance && performanceRange
      ? performanceRange
      : {
          startMs: scoreRange.startBeat * beatLength,
          durationMs: (scoreRange.endBeat - scoreRange.startBeat) * beatLength,
        };

  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;

    setPlotWidth(plot.getBoundingClientRect().width);
    const observer = new ResizeObserver(() => setPlotWidth(plot.getBoundingClientRect().width));
    observer.observe(plot);
    return () => observer.disconnect();
  }, [showPerformance]);

  const highest = Math.max(1, ...players.map((player) => sumDetailedScore(player.detailedScore[0])));
  const visibleGap = plotWidth > 0 ? MIN_VISIBLE_GAP_PX / plotWidth : 0;
  const performanceLines = showPerformance
    ? players.map(({ performanceData }) => (performanceData ? smoothPerformance(performanceData, visibleGap) : []))
    : [];
  const colors = players.map(({ playerNumber }) => (useColors ? styles.colors.players[playerNumber].text : 'white'));
  const scoreChart = showPerformance
    ? undefined
    : getScoreCrossings(
        players.map(({ scoreTimeline, detailedScore }) =>
          scoreTimeline && scoreTimeline.length > 1
            ? { scores: scoreTimeline.map(sumDetailedScore), recorded: true }
            : { scores: [0, sumDetailedScore(detailedScore[0])], recorded: false },
        ),
      );
  const scoreSpans = scoreChart?.spans.map((span) =>
    span.map(({ player, points }) => (
      <path
        key={player}
        d={`M${points.map(({ time, score }) => toCoordinates({ time, fraction: score / highest })).join(' L')}`}
        fill="none"
        stroke={colors[player]}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    )),
  );
  const performancePathsByPlayer = performanceLines.map((line) => performancePaths(line, visibleGap, progress));

  return (
    <Box
      className="h-32 min-h-32 w-full shrink-0 items-stretch justify-start gap-1 p-3 transition-[height] duration-300 md:h-36 2xl:h-48"
      style={height ? { height } : undefined}
      data-test="score-chart">
      <div className="flex items-center justify-between gap-2">
        <Typography as="div" className="text-inactive text-xs 2xl:text-sm">
          {showPerformance ? 'Player performance over time' : 'Player scores over time'}
        </Typography>
        {performanceRange && (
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
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-y-1">
        <svg
          ref={plotRef}
          viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          aria-hidden="true">
          {GRID_LINES.map((fraction) => (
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
            {scoreSpans?.map((span, index) => (
              <g key={index}>{span}</g>
            ))}
            {performancePathsByPlayer.map(({ path }, index) => (
              <path
                key={players[index].playerNumber}
                d={path}
                fill="none"
                stroke={colors[index]}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
          {performancePathsByPlayer.map(
            ({ endpoints }, index) =>
              endpoints && (
                <path
                  key={players[index].playerNumber}
                  d={endpoints}
                  fill="none"
                  stroke={colors[index]}
                  strokeWidth={6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ),
          )}
          {scoreChart?.overtakes.map(
            ({ time, score, player }, index) =>
              time <= progress && (
                <path
                  key={index}
                  d={`M${toCoordinates({ time, fraction: score / highest })} h0`}
                  fill="none"
                  stroke={colors[player]}
                  strokeWidth={6}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ),
          )}
        </svg>
        <div className="typography text-inactive relative h-3 text-xs leading-none tabular-nums">
          {TIME_TICKS.map((fraction) => (
            <span
              key={fraction}
              className="absolute"
              style={{
                left: `${fraction * 100}%`,
                transform: `translateX(-${fraction === 0 || fraction === 1 ? fraction * 100 : 50}%)`,
              }}>
              {formatPlaybackTime(song.gap + timeRange.startMs + fraction * timeRange.durationMs)}
            </span>
          ))}
        </div>
      </div>
    </Box>
  );
}

export default ScoreChart;
