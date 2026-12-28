import { Icon } from '~/modules/elements/akui/icon';
import { colorSets, goldFillBase } from '~/modules/game-engine/drawing/styles';
import isE2E from '~/modules/utils/is-e2-e';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';
import { cn } from '~/utils/cn';

const GOLD = goldFillBase.toHexString();

// Fixed rather than random so every render (and every reader) sees the same show
// `left` and `top` are the middle of a burst within the label - near its edges, as the text covers the rest
const BURSTS = [
  { left: 4, top: 10, size: 46, color: colorSets.eurovisionBlue.text, delay: 0 },
  { left: 52, top: 100, size: 42, color: colorSets.eurovisionGreen.text, delay: 1.2 },
  { left: 97, top: 5, size: 50, color: colorSets.eurovisionPink.text, delay: 2.4 },
];
// Starts and ends on the same colour, so the loop has no seam
const TEXT_COLORS = `linear-gradient(100deg, ${[
  GOLD,
  colorSets.eurovisionOrange.text,
  colorSets.eurovisionPink.text,
  colorSets.eurovisionBlue.text,
  GOLD,
].join(', ')})`;
const RAYS = Array.from({ length: 10 }, (_, index) => index * 36);

const Burst = ({ size, color }: { size: number; color: string }) => (
  <svg viewBox="-24 -24 48 48" width={size} height={size} aria-hidden="true">
    {RAYS.map((angle, index) => (
      <g key={angle} transform={`rotate(${angle})`}>
        <line x1="0" y1={index % 2 ? -9 : -12} x2="0" y2="-19" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="0" cy={index % 2 ? -16 : -21.5} r="1.6" fill="#fffbe6" />
      </g>
    ))}
  </svg>
);

interface Props {
  // Off once the playlist is picked - the fireworks are there to draw the eye to it
  fireworks: boolean;
}

export const NewYearsEvePlaylistLabel = ({ fireworks }: Props) => {
  const [graphicLevel] = useSettingValue(GraphicSetting);
  const isAnimated = fireworks && graphicLevel === 'high' && !isE2E();

  return (
    // Gold is unreadable on the selected playlist's orange, so it's left out there
    <span className="relative inline-flex items-center gap-2" style={fireworks ? { color: GOLD } : undefined}>
      {isAnimated && (
        <span
          data-test="new-years-eve-playlist-fireworks"
          className="pointer-events-none absolute inset-0 motion-reduce:hidden"
          aria-hidden="true">
          {BURSTS.map(({ left, top, size, color, delay }) => (
            <span
              key={left}
              className="absolute animate-[newYearBurst_3.6s_ease-out_infinite] opacity-0"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                animationDelay: `${delay}s`,
              }}>
              <Burst size={size} color={color} />
            </span>
          ))}
        </span>
      )}
      <span
        className={cn(
          'relative',
          fireworks && 'bg-size-[200%_100%] bg-clip-text text-transparent',
          isAnimated && 'animate-[newYearColors_6s_linear_infinite] motion-reduce:animate-none',
        )}
        style={fireworks ? { backgroundImage: TEXT_COLORS } : undefined}>
        New Year&apos;s Eve
      </span>
      <Icon
        icon="mdi:party-popper"
        width="1.2em"
        height="1.2em"
        className={cn(
          'relative',
          isAnimated && 'animate-[newYearPopper_2.4s_ease-in-out_infinite] motion-reduce:animate-none',
        )}
      />
    </span>
  );
};
