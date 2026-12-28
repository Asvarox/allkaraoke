import { motion } from 'motion/react';
import { useState } from 'react';

import { Chip } from '~/modules/elements/akui/chip';
import { highlightSurface } from '~/modules/elements/akui/surfaces';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import MenuTile from '~/routes/welcome/menu-tile';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';
import { cn } from '~/utils/cn';

interface Props {
  onClick: () => void;
}

/** The way into Wrapped. Rendered by the menu only once there is one, as the tile has to register with its navigation */
function WrappedTile({ onClick }: Props) {
  const reducedMotion = usePrefersReducedMotion();
  // Clipped only while growing, or the focused tile, which is a bit bigger, would be cut off
  const [isGrowing, setIsGrowing] = useState(!reducedMotion);

  return (
    // The history is read after the menu shows, so the row grows in for the tiles above not to jump. The gap
    // above it is inside, with the margin taking back the column's own, to grow along
    <motion.div
      className={cn('-mt-4 shrink-0 max-lg:-mt-3 lg:-mt-6', isGrowing && 'overflow-hidden')}
      initial={reducedMotion ? false : { height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      transition={{ duration: 0.3, ease: 'easeInOut' }}
      onAnimationComplete={() => setIsGrowing(false)}>
      <div className="pt-4 max-lg:pt-3 lg:pt-6">
        <MenuTile
          name="wrapped"
          label={`Wrapped ${WRAPPED_YEAR}`}
          displayLabel={
            <div className="flex items-center gap-2">
              <Chip variant="violet">New</Chip> Wrapped {WRAPPED_YEAR}
            </div>
          }
          hint="Your top songs, artists and scores"
          remoteIcon="play"
          onClick={onClick}
          className={cn(highlightSurface, 'h-auto w-full')}
        />
      </div>
    </motion.div>
  );
}

export default WrappedTile;
