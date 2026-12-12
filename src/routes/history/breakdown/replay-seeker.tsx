import { PointerEvent, useRef, useState } from 'react';

import Typography from '~/modules/elements/akui/primitives/typography';
import formatTime from '~/modules/utils/format-time';

interface Props {
  /** Video time the replay is at, in ms */
  position: number;
  end: number;
  onSeek: (time: number) => void;
}

/**
 * A media player's seek bar, for the pointer: the keyboard moves through the song a line at a time
 * with the buttons beside it. Dragging shows where it will land and seeks once let go.
 */
export function ReplaySeeker({ position, end, onSeek }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? position;
  const share = end > 0 ? Math.min(1, Math.max(0, shown / end)) : 0;

  const timeAt = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (!box?.width) return 0;
    return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * end;
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
      <Typography className="text-sm tabular-nums" data-test="replay-position">
        {formatTime(shown)}
      </Typography>
      <div
        ref={track}
        role="slider"
        tabIndex={-1}
        aria-label="Replay position"
        aria-valuemin={0}
        aria-valuemax={Math.round(end / 1000)}
        aria-valuenow={Math.round((share * end) / 1000)}
        aria-valuetext={formatTime(shown)}
        className="group relative h-6 min-w-12 flex-1 cursor-pointer touch-none"
        data-test="replay-seeker"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragged(timeAt(event));
        }}
        onPointerMove={(event) => dragged !== null && setDragged(timeAt(event))}
        onPointerUp={(event) => {
          if (dragged === null) return;
          setDragged(null);
          onSeek(timeAt(event));
        }}
        onPointerCancel={() => setDragged(null)}>
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
          <div className="bg-active h-full" style={{ width: `${share * 100}%` }} />
        </div>
        <div
          className="bg-active absolute top-1/2 size-3.5 -translate-1/2 rounded-full transition-transform group-hover:scale-125"
          style={{ left: `${share * 100}%` }}
        />
      </div>
      {/* A phone has room for the bar only with one of the times */}
      <Typography className="text-sm tabular-nums opacity-70 max-sm:hidden">{formatTime(end)}</Typography>
    </div>
  );
}
