import { CSSProperties } from 'react';

import { colorSets, goldFillBase } from '~/modules/game-engine/drawing/styles';
import isE2E from '~/modules/utils/is-e2-e';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';
import { cn } from '~/utils/cn';

const GOLD = goldFillBase.toHexString();

// Fixed rather than random so every render (and every reader) sees the same show
// `left` and `top` are the middle of a burst within the label, `delay` is in seconds
const BURSTS = [
  { left: 27, top: 42, color: colorSets.eurovisionBlue.text, delay: 0 },
  { left: 94, top: 36, color: colorSets.eurovisionPink.text, delay: 1.6 },
  { left: 62, top: 42, color: colorSets.eurovisionGreen.text, delay: 3.2 },
];
// Every spark hangs in the air for its own time and falls its own distance. The multipliers are coprime with
// the number of sparks, so the values are spread evenly without neighbours falling together
const SPARK_COUNT = 13;
const SPARKS = Array.from({ length: SPARK_COUNT }, (_, index) => ({
  angle: (index * 360) / SPARK_COUNT,
  reach: 13 + ((index * 5) % SPARK_COUNT) * 0.8,
  hang: 0.1 + ((index * 8) % SPARK_COUNT) * 0.055,
  fall: 14 + ((index * 6) % SPARK_COUNT) * 1.3,
  isWhite: index % 4 === 1,
}));
// Starts and ends on the same colour, so the loop has no seam
const TEXT_COLORS = `linear-gradient(100deg, ${[
  GOLD,
  colorSets.eurovisionOrange.text,
  colorSets.eurovisionPink.text,
  colorSets.eurovisionBlue.text,
  GOLD,
].join(', ')})`;

const Burst = ({ color, delay }: { color: string; delay: number }) =>
  SPARKS.map(({ angle, reach, hang, fall, isWhite }) => {
    const style: CSSProperties & Record<`--${string}`, string> = {
      '--spark-reach': `${-reach}px`,
      '--spark-fall': `${fall}px`,
      rotate: `${angle}deg`,
      backgroundColor: isWhite ? '#fffbe6' : color,
      animationDelay: `${delay}s, ${delay + hang}s`,
    };
    return (
      <span
        key={angle}
        className="absolute -top-1 -left-px h-2 w-0.5 animate-[newYearSparkOut_4.8s_ease-out_infinite_backwards,newYearSparkFall_4.8s_ease-in_infinite] rounded-full"
        style={style}
      />
    );
  });

interface Props {
  // Off once the playlist is picked - the fireworks are there to draw the eye to it
  fireworks: boolean;
}

export const NewYearsEvePlaylistLabel = ({ fireworks }: Props) => {
  const [graphicLevel] = useSettingValue(GraphicSetting);
  const isAnimated = fireworks && graphicLevel === 'high' && !isE2E();

  return (
    <span className="relative isolate inline-flex items-center">
      {isAnimated && (
        <span
          data-test="new-years-eve-playlist-fireworks"
          className="pointer-events-none absolute inset-0 -z-1 motion-reduce:hidden"
          aria-hidden="true">
          {BURSTS.map(({ left, top, color, delay }) => (
            <span key={left} className="absolute" style={{ left: `${left}%`, top: `${top}%` }}>
              <Burst color={color} delay={delay} />
            </span>
          ))}
        </span>
      )}
      <span
        className={cn(
          // The dark edge keeps the letters apart from the sparks behind them, which share their colours
          // Gold is unreadable on the selected playlist's orange, so it's left out there
          fireworks && 'bg-size-[200%_100%] bg-clip-text text-transparent drop-shadow-[0_0_2px_black]',
          isAnimated && 'animate-[newYearColors_6s_linear_infinite] motion-reduce:animate-none',
        )}
        style={fireworks ? { backgroundImage: TEXT_COLORS } : undefined}>
        New Year&apos;s Eve
      </span>
    </span>
  );
};
