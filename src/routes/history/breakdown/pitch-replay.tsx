import { useMeasure } from 'react-use';

import { noDistanceNoteTypes } from '~/consts';
import styles from '~/modules/game-engine/drawing/styles';
import { LineResult, SingerAnalysis, getReplayPoints } from '~/modules/songs/stats/analyse-performance';
import { PerformanceRecording } from '~/modules/songs/stats/performance-recording';
import { cn } from '~/utils/cn';

interface Props {
  recording: PerformanceRecording;
  analysis: SingerAnalysis;
  line: LineResult;
  /** Song beat the replay has reached, where the playhead is drawn */
  playBeat: number;
  /** Draws the whole line rather than only what had been sung by `playBeat`, as when paused */
  revealAll?: boolean;
  /** Fades the line out, for a pause in the song */
  hidden?: boolean;
  className?: string;
}

const PADDING_BEATS = 1;
const PADDING_PITCH = 3;
/** Notes are this share of a semitone's height, but never thinner or thicker than the bounds below */
const NOTE_HEIGHT_SHARE = 0.8;
const MIN_NOTE_HEIGHT = 8;
const MAX_NOTE_HEIGHT = 24;
/** Readings further apart than this are drawn as separate strokes, so silence shows as a gap */
const MAX_JOIN_BEATS = 0.5;
/** A reading this many semitones off the one before is a detection jump, not a glide, so the line breaks there */
const MAX_JOIN_PITCH = 4;

/**
 * One lyric line drawn like the game's note track: the target notes, with the pitch range the setup's
 * tolerance still scores as a hit behind them, the notes the singer was scored for over them, and the
 * pitch the mic heard as a line on top, with the lyrics under it.
 * Unless `revealAll`, only what had been sung by `playBeat` is drawn, which is what makes it a replay.
 */
export function PitchReplay({
  recording,
  analysis,
  line,
  playBeat,
  revealAll = false,
  hidden = false,
  className,
}: Props) {
  // Keyed by line, so each one slides in as it comes up; fading out works only once that has finished
  const lineMotion = cn('animate-line-enter transition-opacity motion-reduce:animate-none', hidden && 'opacity-0');
  // Drawn in the box's own pixels, so the notes keep their shape at any size the layout leaves it
  const [chart, { width, height }] = useMeasure<HTMLDivElement>();
  const notes = line.section.notes;
  const startBeat = line.start - PADDING_BEATS;
  const endBeat = line.end + PADDING_BEATS;
  const pitches = notes.map((note) => note.pitch);
  // Readings round to the nearest semitone, which hits within `tolerance` semitones of the note
  const toleranceReach = recording.setup.tolerance + 0.5;
  const paddingPitch = Math.max(PADDING_PITCH, Math.ceil(toleranceReach));
  const minPitch = Math.min(...pitches) - paddingPitch;
  const maxPitch = Math.max(...pitches) + paddingPitch;
  const revealedUntil = revealAll ? Infinity : playBeat;

  const x = (beat: number) => ((beat - startBeat) / (endBeat - startBeat)) * width;
  const y = (pitch: number) => height - ((pitch - minPitch) / (maxPitch - minPitch)) * height;
  const noteHeight = Math.min(
    MAX_NOTE_HEIGHT,
    Math.max(MIN_NOTE_HEIGHT, (height / (maxPitch - minPitch)) * NOTE_HEIGHT_SHARE),
  );

  const colors = styles.colors.players[analysis.singer.playerNumber] ?? styles.colors.players[0];
  const lineNotes = new Set(notes);
  const playerNotes = analysis.playerNotes.filter(
    (playerNote) => lineNotes.has(playerNote.note) && playerNote.start <= revealedUntil,
  );

  const strokes: string[] = [];
  let last = { beat: -Infinity, pitch: 0 };
  for (const point of getReplayPoints(recording, analysis.singer, notes, startBeat, Math.min(endBeat, revealedUntil))) {
    const coordinates = `${x(point.beat).toFixed(1)},${y(point.pitch).toFixed(1)}`;
    const joins = point.beat - last.beat <= MAX_JOIN_BEATS && Math.abs(point.pitch - last.pitch) <= MAX_JOIN_PITCH;
    if (joins) strokes[strokes.length - 1] += ` ${coordinates}`;
    else strokes.push(coordinates);
    last = point;
  }

  return (
    <div
      className={cn('flex min-h-0 w-full flex-col gap-1 overflow-hidden rounded-md bg-black/40 pb-2', className)}
      data-test="pitch-replay">
      <div ref={chart} className="relative min-h-0 flex-1">
        <svg
          key={line.index}
          viewBox={`0 0 ${width || 1} ${height || 1}`}
          className={cn('absolute inset-0 size-full', lineMotion)}
          role="img"
          aria-label={`Notes sung for the line "${line.lyrics}"`}>
          {notes
            .filter((note) => !noDistanceNoteTypes.includes(note.type))
            .map((note) => (
              <rect
                key={`tolerance-${note.start}`}
                x={x(note.start)}
                y={y(note.pitch + toleranceReach)}
                width={Math.max(2, x(note.start + note.length) - x(note.start))}
                height={y(note.pitch - toleranceReach) - y(note.pitch + toleranceReach)}
                rx={4}
                className="fill-white/10"
                data-test="replay-tolerance"
              />
            ))}
          {notes.map((note) => {
            const lineStyle = note.type === 'star' ? styles.colors.lines.star : styles.colors.lines.normal;
            return (
              <rect
                key={`target-${note.start}`}
                x={x(note.start)}
                y={y(note.pitch) - noteHeight / 2}
                width={Math.max(2, x(note.start + note.length) - x(note.start))}
                height={noteHeight}
                rx={noteHeight / 2}
                fill={note.type === 'freestyle' ? styles.colors.lines.freestyle.fill : lineStyle.fill}
                stroke={lineStyle.stroke}
              />
            );
          })}
          {playerNotes.map((playerNote) => {
            const onPitch = playerNote.distance === 0 || noDistanceNoteTypes.includes(playerNote.note.type);
            const pitch = playerNote.note.pitch + (onPitch ? 0 : playerNote.distance);
            const length = Math.min(playerNote.length, Math.max(0, revealedUntil - playerNote.start));
            const style = onPitch ? (playerNote.isPerfect ? colors.perfect : colors.hit) : colors.miss;
            return (
              <rect
                key={`sung-${playerNote.start}`}
                x={x(playerNote.start)}
                y={y(pitch) - noteHeight / 2}
                width={Math.max(2, x(playerNote.start + length) - x(playerNote.start))}
                height={noteHeight}
                rx={noteHeight / 2}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={style.lineWidth}
              />
            );
          })}
          {strokes.map((points, index) => (
            <polyline
              key={index}
              points={points}
              fill="none"
              stroke="white"
              strokeOpacity={0.85}
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {playBeat >= startBeat && playBeat <= endBeat && (
            <line
              x1={x(playBeat)}
              x2={x(playBeat)}
              y1={0}
              y2={height}
              className="stroke-active"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
      <p
        key={line.index}
        className={cn('typography text-md flex flex-wrap justify-center px-3', lineMotion)}
        data-test="replay-lyrics">
        {line.notes.map(({ note, hit }) => (
          <span
            key={note.start}
            className={cn(
              'whitespace-pre',
              !revealAll && note.start > playBeat ? 'text-inactive' : hit ? 'text-success' : 'text-danger',
            )}>
            {note.lyrics.replaceAll('~', '')}
          </span>
        ))}
      </p>
    </div>
  );
}
