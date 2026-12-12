import { useEffect, useRef } from 'react';

import { ScrollableRow } from '~/modules/elements/akui/scrollable-container';
import { LineResult } from '~/modules/songs/stats/analyse-performance';
import { cn } from '~/utils/cn';

const accuracyClass = (accuracy: number) =>
  accuracy >= 0.8 ? 'bg-success' : accuracy >= 0.5 ? 'bg-warning' : 'bg-danger';

interface Props {
  lines: LineResult[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  describe: (line: LineResult) => string;
}

/**
 * One bar per line, as wide as the line is long and as tall as it was sung well. Past what fits, bars
 * keep a minimum width and the map scrolls sideways as the song lists do, keeping the selected line
 * in view. Pointer only: the keyboard steps through lines with the replay's own buttons.
 */
export function SongMap({ lines, selectedIndex, onSelect, describe }: Props) {
  const selected = useRef<HTMLDivElement>(null);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [selectedIndex, lines]);

  return (
    <ScrollableRow className="w-full" contentClassName="h-12 items-end gap-0.5 p-1" data-test="song-map">
      {lines.map((line) => (
        <div
          key={line.index}
          ref={line.index === selectedIndex ? selected : undefined}
          title={describe(line)}
          onClick={() => onSelect(line.index)}
          data-test={`song-map-line-${line.index}`}
          style={{ flexGrow: Math.max(1, line.end - line.start), height: `${25 + line.accuracy * 75}%` }}
          className={cn(
            'min-w-3 basis-0 cursor-pointer rounded-sm transition-opacity',
            accuracyClass(line.accuracy),
            line.index === selectedIndex ? 'outline-active outline-2 outline-offset-1' : 'opacity-60',
          )}
        />
      ))}
    </ScrollableRow>
  );
}
