import { useEffect } from 'react';

import {
  EXIT_DURATION,
  SKY,
  SceneProps,
  sceneTransition,
  useSceneShown,
} from '~/modules/elements/background/scene-transition';
import Skyline from '~/modules/new-years-eve/background/skyline';

export const NewYearBackground = ({ animate, appear, visible = true, onEntered, onExited }: SceneProps) => {
  const shown = useSceneShown({ animate, appear, visible });

  useEffect(() => {
    if (visible || !animate) return;
    const timeout = setTimeout(() => onExited?.(), EXIT_DURATION);
    return () => clearTimeout(timeout);
  }, [visible, animate, onExited]);

  return (
    <div data-test="new-year-background" className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to bottom, #060820 0%, #15124a 40%, #48246f 70%, #a34a7c 92%, #d9785f 100%)',
          opacity: shown ? 1 : 0,
          transition: sceneTransition(animate, shown, 'opacity', SKY),
        }}
        onTransitionEnd={(e) => {
          if (shown && e.target === e.currentTarget) onEntered?.();
        }}
      />
      <Skyline animate={animate} shown={shown} />
    </div>
  );
};
