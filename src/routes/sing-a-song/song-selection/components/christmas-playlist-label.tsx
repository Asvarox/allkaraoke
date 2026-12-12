import { CSSProperties } from 'react';

import { Icon } from '~/modules/elements/akui/icon';
import { colorSets } from '~/modules/game-engine/drawing/styles';
import isE2E from '~/modules/utils/is-e2-e';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';

// Fixed rather than random so every render (and every reader) sees the same burst pattern
// `left` spans the word and the tree icon - the last two sit behind the tree
const SPARKLES = [
  { left: 6, dx: -14, dy: -17, size: 11, delay: 0, duration: 2.8 },
  { left: 22, dx: -4, dy: 18, size: 9, delay: 1.6, duration: 2.6 },
  { left: 38, dx: 4, dy: -19, size: 12, delay: 0.7, duration: 3 },
  { left: 54, dx: -3, dy: 17, size: 10, delay: 2.3, duration: 2.7 },
  { left: 70, dx: 6, dy: -18, size: 11, delay: 1.2, duration: 2.9 },
  { left: 88, dx: -6, dy: 16, size: 10, delay: 2.8, duration: 2.6 },
  { left: 93, dx: 12, dy: -18, size: 12, delay: 0.4, duration: 3.1 },
];

const Sparkle = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M12 0 L14.4 9.6 L24 12 L14.4 14.4 L12 24 L9.6 14.4 L0 12 L9.6 9.6 Z" fill="#ffd23f" />
    <circle cx="12" cy="12" r="3" fill="#fffbe6" />
  </svg>
);

interface Props {
  // Off once the playlist is picked - the sparkles are there to draw the eye to it
  sparkles: boolean;
}

export const ChristmasPlaylistLabel = ({ sparkles }: Props) => {
  const [graphicLevel] = useSettingValue(GraphicSetting);
  const showSparkles = sparkles && graphicLevel === 'high' && !isE2E();

  return (
    // Text and tree share one wrapper so the sparkles can burst from behind both
    <span className="relative inline-flex items-center gap-2">
      {showSparkles && (
        <span
          data-test="christmas-playlist-sparkles"
          className="pointer-events-none absolute inset-0 motion-reduce:hidden"
          aria-hidden="true">
          {SPARKLES.map(({ left, dx, dy, size, delay, duration }, index) => (
            <span
              key={index}
              className="absolute top-1/2 animate-[christmasSparkle_ease-out_infinite] opacity-0"
              style={
                {
                  left: `${left}%`,
                  filter: 'drop-shadow(0 0 3px rgba(255,190,40,0.9))',
                  '--sparkle-dx': `${dx}px`,
                  '--sparkle-dy': `${dy}px`,
                  animationDelay: `${delay}s`,
                  animationDuration: `${duration}s`,
                } as CSSProperties
              }>
              <Sparkle size={size} />
            </span>
          ))}
        </span>
      )}
      {/* Single span, otherwise the button's flex gap splits the word */}
      <span className="relative">
        <span style={{ color: colorSets.christmasRed.text }}>Chris</span>
        <span style={{ color: colorSets.christmasGreen.text }}>tmas</span>
      </span>
      <Icon
        icon="mdi:pine-tree"
        width="1.2em"
        height="1.2em"
        className="relative"
        style={{ color: colorSets.christmasGreen.text }}
      />
    </span>
  );
};
