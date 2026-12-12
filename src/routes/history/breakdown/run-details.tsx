import { ReactNode, useRef, useState } from 'react';

import { Icon } from '~/modules/elements/akui/icon';
import Typography from '~/modules/elements/akui/primitives/typography';
import { Skeleton } from '~/modules/elements/akui/skeleton';
import { interactiveFocus } from '~/modules/elements/akui/surfaces';
import { NavButton } from '~/modules/elements/nav-controls';
import { Tooltip } from '~/modules/elements/tooltip';
import { VideoPlayerRef } from '~/modules/elements/video-player';
import {
  analyseSinger,
  getRecordingBeatLength,
  LineResult,
  SingerAnalysis,
} from '~/modules/songs/stats/analyse-performance';
import { PerformanceRecording } from '~/modules/songs/stats/performance-recording';
import { cn } from '~/utils/cn';

import { PlayHistoryEntry } from '../use-play-history';
import { formatTime } from './format-time';
import { PitchReplay } from './pitch-replay';
import { ReplaySeeker } from './replay-seeker';
import { ReplayVideo } from './replay-video';
import { SongMap } from './song-map';
import { InfoTile, StatTile, TileLabel } from './tiles';
import { useLineReplay } from './use-line-replay';

interface Props {
  entry: PlayHistoryEntry;
  /** `undefined` while it loads, `null` when the run kept none */
  recording: PerformanceRecording | null | undefined;
  onBack: () => void;
}

/** The selected run: its title, then a breakdown of how each singer did and a replay of their pitch */
export function RunDetails({ entry, recording, onBack }: Props) {
  if (recording?.singers.length) return <RecordedRun entry={entry} recording={recording} onBack={onBack} />;

  return (
    <>
      <RunTitle entry={entry} recording={recording} onBack={onBack} />
      <div className="grid shrink-0 grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        {recording === undefined
          ? Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[5.5rem] rounded-xl" />)
          : entry.scores.map((score) => (
              <StatTile key={score.name} label={score.name} value={score.score.toLocaleString()} />
            ))}
      </div>
      {recording === undefined ? (
        <Skeleton className="min-h-56 flex-1 rounded-xl" />
      ) : (
        <InfoTile className="min-h-56 flex-1 items-center justify-center gap-2 text-center" data-test="no-breakdown">
          <Icon icon="ic:baseline-visibility-off" width="3rem" height="3rem" className="opacity-60" />
          <Typography className="text-md">There&apos;s no breakdown of this run</Typography>
          <Typography className="text-sm opacity-70">Only the most recent runs keep what the mics heard.</Typography>
        </InfoTile>
      )}
    </>
  );
}

const describeTendency = ({ flatBeats, sharpBeats }: SingerAnalysis) => {
  const offPitch = flatBeats + sharpBeats;
  if (offPitch < 1) return 'Spot on';
  const flatShare = flatBeats / offPitch;
  return flatShare >= 0.65 ? 'Too low' : flatShare <= 0.35 ? 'Too high' : 'Both ways';
};

function RecordedRun({
  entry,
  recording,
  onBack,
}: {
  entry: PlayHistoryEntry;
  recording: PerformanceRecording;
  onBack: () => void;
}) {
  const analyses = recording.singers.map((singer) => analyseSinger(recording, singer));
  const [singerIndex, setSingerIndex] = useState(0);
  const [lineIndex, setLineIndex] = useState(0);
  const analysis = analyses[Math.min(singerIndex, analyses.length - 1)];
  const { lines } = analysis;
  const line = lines[lineIndex];
  const beatLength = getRecordingBeatLength(recording);
  const player = useRef<VideoPlayerRef>(null);
  const { video } = recording.song;
  const [skipPauses, setSkipPauses] = useState(true);
  const replay = useLineReplay({
    lines,
    beatLength,
    gap: recording.song.gap,
    selectedIndex: lineIndex,
    onSelect: setLineIndex,
    video: player,
    hasVideo: !!video,
    skipPauses,
  });

  const selectLine = (index: number) => replay.selectLine(Math.max(0, Math.min(lines.length - 1, index)));
  // Times as the video shows them, which is what a singer remembers the song by
  const lineTime = (result: LineResult) => formatTime(result.start * beatLength + recording.song.gap);

  return (
    <>
      <RunTitle entry={entry} recording={recording} onBack={onBack}>
        {analyses.length > 1 && (
          // At most half the row beside the title, under it on a phone; a long name is cut short, in full on hover
          <div className="flex min-w-0 shrink gap-2 sm:max-w-1/2 sm:justify-end" data-test="singer-tabs">
            {analyses.map(({ singer }, index) => (
              <NavButton
                key={index}
                name={`singer-${index}`}
                size="small"
                title={singer.name}
                remoteLabel={singer.name}
                onClick={() => setSingerIndex(index)}
                className={cn(
                  'group max-w-56 min-w-0 shrink px-4 normal-case',
                  index === singerIndex && interactiveFocus,
                )}>
                <span
                  className={cn(
                    'truncate',
                    index === singerIndex && 'text-active group-data-[focused=true]:text-current',
                  )}>
                  {singer.name}
                </span>
              </NavButton>
            ))}
          </div>
        )}
      </RunTitle>

      <div className="grid shrink-0 grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6" data-test="performance-summary">
        <StatTile label="Notes hit" value={`${analysis.notesHit} / ${analysis.notesTotal}`} />
        <StatTile label="On pitch" value={`${Math.round(analysis.accuracy * 100)}%`} />
        <StatTile label="Perfect notes" value={`${analysis.perfectNotes}`} />
        <StatTile label="When off pitch" value={describeTendency(analysis)} />
      </div>

      {/* The only part that gives way when the screen is short */}
      <InfoTile className="min-h-64 flex-1 gap-2">
        <div className="flex items-center justify-between gap-4">
          <TileLabel>Replay</TileLabel>
          {line && (
            <Typography className="truncate text-sm" data-test="replay-line-info">
              Line {lineIndex + 1} of {lines.length} · {lineTime(line)} · {line.missedNotes} of {line.notes.length}{' '}
              missed
            </Typography>
          )}
        </div>
        {/* The video beside the chart, or above it once the tile is too narrow for both */}
        <div className="flex min-h-0 flex-1 gap-3 max-md:flex-col">
          {video && (
            // As tall as the chart and as wide as that allows, up to 2/5 of the box; past that the
            // embed letterboxes itself
            <ReplayVideo
              video={video}
              player={player}
              onStateChange={replay.onVideoState}
              onClick={replay.toggle}
              className="aspect-video w-full shrink-0 md:h-full md:w-auto md:max-w-2/5"
            />
          )}
          {line && (
            <PitchReplay
              className="min-h-40 min-w-0 flex-1"
              recording={recording}
              analysis={analysis}
              line={line}
              playBeat={replay.playBeat}
              revealAll={!replay.playing}
              hidden={replay.inPause}
            />
          )}
        </div>
        <div className="flex items-center gap-2" data-test="replay-controls">
          <Tooltip title="Previous section">
            <NavButton
              name="previous-line"
              size="mini"
              remoteLabel="Previous section"
              aria-label="Previous section"
              leftIcon={<Icon icon="ic:baseline-keyboard-arrow-left" />}
              onClick={() => selectLine(lineIndex - 1)}
            />
          </Tooltip>
          <NavButton
            name="replay"
            size="mini"
            remoteLabel={replay.playing ? 'Pause' : 'Play'}
            remoteIcon="play"
            aria-label={replay.playing ? 'Pause' : 'Play'}
            leftIcon={<Icon icon={replay.playing ? 'ic:baseline-pause' : 'ic:baseline-play-arrow'} />}
            onClick={replay.toggle}
          />
          <Tooltip title="Next section">
            <NavButton
              name="next-line"
              size="mini"
              remoteLabel="Next section"
              aria-label="Next section"
              leftIcon={<Icon icon="ic:baseline-keyboard-arrow-right" />}
              onClick={() => selectLine(lineIndex + 1)}
            />
          </Tooltip>
          <ReplaySeeker position={replay.position} end={replay.endTime} onSeek={replay.seekTime} />
          <Tooltip title={`Skip instrumental sections: ${skipPauses ? 'on' : 'off'}`}>
            <NavButton
              name="skip-pauses"
              size="mini"
              remoteLabel={`Skip instrumental: ${skipPauses ? 'on' : 'off'}`}
              aria-label="Skip instrumental sections"
              aria-pressed={skipPauses}
              subtleFocused={skipPauses}
              className={cn('group', !skipPauses && 'opacity-60')}
              leftIcon={
                <Icon
                  icon="ic:baseline-next-plan"
                  className={cn(skipPauses && 'text-active group-data-[focused=true]:text-current')}
                />
              }
              onClick={() => setSkipPauses(!skipPauses)}
            />
          </Tooltip>
        </div>
      </InfoTile>

      <InfoTile>
        <TileLabel>Song map</TileLabel>
        <SongMap
          lines={lines}
          selectedIndex={lineIndex}
          onSelect={selectLine}
          describe={(result) => `${lineTime(result)} · ${result.lyrics} · ${Math.round(result.accuracy * 100)}%`}
        />
      </InfoTile>
    </>
  );
}

/** As the song preview has it: a way back beside the title, which wraps in full, the artist under it */
function RunTitle({
  entry,
  recording,
  onBack,
  children,
}: {
  entry: PlayHistoryEntry;
  recording: PerformanceRecording | null | undefined;
  onBack: () => void;
  /** Beside the title, on the right */
  children?: ReactNode;
}) {
  // A song removed from the library since still has the title it was recorded with
  const title = entry.song?.title ?? recording?.song.title ?? '[Deleted song]';
  const artist = entry.song?.artist ?? recording?.song.artist;

  return (
    <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-2">
          {/* Pointer only: the keyboard has Backspace, and the phone its own control */}
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to the main menu"
            className="text-active flex shrink-0 cursor-pointer items-center">
            <Icon icon="ic:baseline-arrow-back" className="drop-shadow-legible text-2xl" />
          </button>
          <Typography
            active
            className="text-shadow-legible min-w-0 flex-1 text-xl leading-tight font-bold text-balance"
            data-test="run-title">
            {title}
          </Typography>
        </div>
        {artist && <Typography className="text-shadow-legible truncate text-sm opacity-80">{artist}</Typography>}
      </div>
      {children}
    </div>
  );
}
