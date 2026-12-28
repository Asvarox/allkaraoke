import { animate } from 'motion/react';
import { useEffect, useState } from 'react';

import { useStill } from './still-context';

/** Goes from 0 to 1 as the slide shows, for the bars whose length is set in render */
export default function useGrowth(after = 0) {
  const still = useStill();
  const [growth, setGrowth] = useState(still ? 1 : 0);

  useEffect(() => {
    if (still) return;
    const controls = animate(0, 1, { delay: after, duration: 1, ease: 'easeOut', onUpdate: setGrowth });
    return () => controls.stop();
  }, [still, after]);

  // Also when it becomes still halfway through
  return still ? 1 : growth;
}
