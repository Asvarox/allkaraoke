import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import Box from '~/modules/elements/akui/primitives/box';
import { Typography } from '~/modules/elements/akui/primitives/typography';
import styles from '~/modules/game-engine/drawing/styles';
import { CoverageTimeline, smoothCoverage } from '~/modules/game-engine/game-state/helpers/calculate-coverage';
import { sumDetailedScore } from '~/modules/game-engine/game-state/helpers/calculate-score';
import { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import { PlayerScore } from '~/routes/game/singing/post-game/post-game-view';

import { groupOvertakeMarkers, MARKER_DIAMETER } from './overtake-markers';
import { getScoreCrossings } from './score-crossings';
import { getRangeProgress, PlaybackRange } from './score-utils';

interface Props {
  register: RegisterFunc;
  players: PlayerScore[];
  defaultToCoverage: boolean;
  revealTime: number;
  revealFinished: boolean;
  songGap: number;
  scoreTimeRange: PlaybackRange;
  coverageRange?: PlaybackRange;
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

type CoveragePoint = CoverageTimeline[number][number];
const toCoordinates = ({ time, fraction }: CoveragePoint) => `${time * VIEWBOX},${toY(fraction)}`;

function coverageCurve(segment: CoveragePoint[]) {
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

function coveragePaths(segments: CoverageTimeline, visibleGap: number) {
  const path: string[] = [];
  const endpoints: CoveragePoint[] = [];
  let previousEnd: CoveragePoint | undefined;

  for (const segment of segments) {
    const start = segment[0];
    if (!start) continue;

    const bridge = previousEnd && start.time - previousEnd.time < visibleGap;
    if (!bridge) {
      if (previousEnd) endpoints.push(previousEnd);
      endpoints.push(start);
    }

    path.push(`${bridge ? 'L' : 'M'}${toCoordinates(start)}`, ...coverageCurve(segment));
    previousEnd = segment[segment.length - 1];
  }
  if (previousEnd) endpoints.push(previousEnd);

  return { path: path.join(' '), endpoints };
}

const chartViews = [
  { id: 'scores', label: 'Show scores', path: 'M5 17 L9 13 H12 L16 9 H18 L21 5' },
  { id: 'coverage', label: 'Note coverage', path: 'M5 14 L8 7 L12 16 L16 5 L19 13 L21 10' },
] as const;

function ScoreChart({
  players,
  defaultToCoverage,
  revealTime,
  revealFinished,
  songGap,
  scoreTimeRange,
  coverageRange,
  useColors = true,
  height,
  register,
}: Props) {
  const [selectedView, setView] = useState<(typeof chartViews)[number]['id']>();
  const plotRef = useRef<SVGSVGElement>(null);
  const [plotSize, setPlotSize] = useState({ width: 0, height: 0 });
  const defaultView = defaultToCoverage ? 'coverage' : 'scores';
  const view = coverageRange ? (selectedView ?? defaultView) : 'scores';
  const showCoverage = view === 'coverage';
  const title = showCoverage ? 'Note coverage over time' : 'Player scores over time';
  const timeRange = showCoverage && coverageRange ? coverageRange : scoreTimeRange;
  const progress = getRangeProgress(revealTime, timeRange, revealFinished);
  const playbackLabel = (fraction: number) =>
    formatPlaybackTime(songGap + timeRange.startMs + fraction * timeRange.durationMs);

  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;

    const measure = () => {
      const { width, height } = plot.getBoundingClientRect();
      setPlotSize((size) => (size.width === width && size.height === height ? size : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  const highest = Math.max(1, ...players.map((player) => sumDetailedScore(player.detailedScore[0])));
  const visibleGap = plotSize.width > 0 ? MIN_VISIBLE_GAP_PX / plotSize.width : 0;
  const coverageLines = players.map(({ coverageData }) =>
    coverageData ? smoothCoverage(coverageData, visibleGap) : [],
  );
  const colors = players.map(({ playerNumber }) => (useColors ? styles.colors.players[playerNumber].text : 'white'));
  const scoreLines = players.map(({ scoreTimeline, detailedScore }) =>
    scoreTimeline && scoreTimeline.length > 1
      ? { scores: scoreTimeline.map(sumDetailedScore), recorded: true }
      : { scores: [0, sumDetailedScore(detailedScore[0])], recorded: false },
  );
  const scoreChart = getScoreCrossings(scoreLines);
  const scoreSpans = scoreChart.spans.map((span) =>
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
  const coveragePathsByPlayer = coverageLines.map((line) => coveragePaths(line, visibleGap));

  return (
    <Box
      className="h-32 min-h-32 w-full shrink-0 items-stretch justify-start gap-1 p-3 transition-[height] duration-300 md:h-36 2xl:h-48"
      style={height ? { height } : undefined}
      data-test="score-chart">
      <div className="flex items-center justify-between gap-2">
        <Typography as="div" className="text-inactive text-xs 2xl:text-sm">
          {title}
        </Typography>
        {coverageRange && (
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
            {!showCoverage && scoreSpans.map((span, index) => <g key={index}>{span}</g>)}
            {showCoverage &&
              coveragePathsByPlayer.map(({ path }, index) => (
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
          {showCoverage &&
            coveragePathsByPlayer.map(
              ({ endpoints }, index) =>
                endpoints.length > 0 && (
                  <path
                    key={players[index].playerNumber}
                    d={endpoints
                      .filter(({ time }) => time <= progress)
                      .map((point) => `M${toCoordinates(point)} h0`)
                      .join(' ')}
                    fill="none"
                    stroke={colors[index]}
                    strokeWidth={6}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ),
            )}
          {!showCoverage && (
            <OvertakeMarkers
              overtakes={scoreChart.overtakes.filter(({ time }) => time <= progress)}
              highest={highest}
              colors={colors}
              plotSize={plotSize}
            />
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
              {playbackLabel(fraction)}
            </span>
          ))}
        </div>
      </div>
      {revealFinished && (
        <>
          <div className="sr-only" hidden={showCoverage}>
            <ChartDataTable
              title="Player scores over time"
              players={players}
              timeRange={scoreTimeRange}
              songGap={songGap}
              rows={scoreLines.map(({ scores }) =>
                scores.map((score, index) => ({ time: index / (scores.length - 1), value: Math.round(score) })),
              )}
            />
          </div>
          {coverageRange && (
            <div className="sr-only" hidden={!showCoverage}>
              <ChartDataTable
                title="Note coverage over time"
                players={players}
                timeRange={coverageRange}
                songGap={songGap}
                rows={coverageLines.map((segments) =>
                  segments.flat().map(({ time, fraction }) => ({ time, value: Math.round(fraction * 100) })),
                )}
                showCoverage
              />
            </div>
          )}
        </>
      )}
    </Box>
  );
}

function ChartDataTable({
  title,
  players,
  timeRange,
  songGap,
  rows,
  showCoverage = false,
}: {
  title: string;
  players: PlayerScore[];
  timeRange: PlaybackRange;
  songGap: number;
  rows: { time: number; value: number }[][];
  showCoverage?: boolean;
}) {
  return (
    <table>
      <caption>
        Chart data for {title.toLowerCase()}
        {showCoverage && '. Times without playable notes are omitted.'}
      </caption>
      <thead>
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Playback time</th>
          <th scope="col">{showCoverage ? 'Note coverage' : 'Score'}</th>
          {showCoverage && <th scope="col">Missed note time</th>}
        </tr>
      </thead>
      <tbody>
        {rows.flatMap((points, player) =>
          points.map(({ time, value }, index) => (
            <tr key={`${player}-${index}`}>
              <th scope="row">{players[player].name}</th>
              <td>{formatPlaybackTime(songGap + timeRange.startMs + time * timeRange.durationMs)}</td>
              <td>
                {value}
                {showCoverage && '%'}
              </td>
              {showCoverage && <td>{100 - value}%</td>}
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

function OvertakeMarkers({
  overtakes,
  highest,
  colors,
  plotSize: { width, height },
}: {
  overtakes: ReturnType<typeof getScoreCrossings>['overtakes'];
  highest: number;
  colors: string[];
  plotSize: { width: number; height: number };
}) {
  if (!width || !height) return null;
  const groups = groupOvertakeMarkers(
    overtakes.map(({ time, score, player }) => ({
      x: time * width,
      y: (toY(score / highest) / VIEWBOX) * height,
      player,
    })),
  );
  const radius = MARKER_DIAMETER / 2;
  return groups.map((group, index) => {
    const { x, y } = group[0];
    const markerColors = [...new Set(group.map(({ player }) => colors[player]))];
    if (markerColors.length === 1) {
      return (
        <path
          key={index}
          d={`M${(x / width) * VIEWBOX},${(y / height) * VIEWBOX} h0`}
          fill="none"
          stroke={markerColors[0]}
          strokeWidth={MARKER_DIAMETER}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    }

    const angle = (2 * Math.PI) / markerColors.length;
    const edge = (part: number) => `${radius * Math.cos(part * angle)},${radius * Math.sin(part * angle)}`;
    return (
      <svg
        key={index}
        x={((x - radius) / width) * VIEWBOX}
        y={((y - radius) / height) * VIEWBOX}
        width={(MARKER_DIAMETER / width) * VIEWBOX}
        height={(MARKER_DIAMETER / height) * VIEWBOX}
        viewBox={`-${radius} -${radius} ${MARKER_DIAMETER} ${MARKER_DIAMETER}`}
        preserveAspectRatio="none">
        {markerColors.map((color, part) => (
          <path key={color} fill={color} d={`M0,0 L${edge(part)} A${radius},${radius} 0 0 1 ${edge(part + 1)} Z`} />
        ))}
      </svg>
    );
  });
}

export default ScoreChart;
