import { useEffect, useState } from 'react';

/** A background that plays an enter and an exit transition instead of just showing up */
export interface SceneProps {
  animate: boolean;
  /** Play the enter transition on mount; otherwise start fully shown. */
  appear?: boolean;
  /** Toggling it plays the enter/exit transition (when animated). */
  visible?: boolean;
  /** The sky fully covers whatever is underneath. */
  onEntered?: () => void;
  /** The exit transition finished. */
  onExited?: () => void;
}

export interface SceneTiming {
  duration: number;
  inDelay: number;
  outDelay: number;
}

// Enter: the sky fades in, then what's on it, and the ground scrolls up. Exit runs backwards.
export const SKY: SceneTiming = { duration: 400, inDelay: 0, outDelay: 470 };
export const GLOW: SceneTiming = { duration: 470, inDelay: 200, outDelay: 200 };
export const GROUND: SceneTiming = { duration: 430, inDelay: 400, outDelay: 0 };
export const EXIT_DURATION = SKY.outDelay + SKY.duration;

export const sceneTransition = (animate: boolean, shown: boolean, property: string, timing: SceneTiming) =>
  animate
    ? `${property} ${timing.duration}ms ${shown ? 'ease-out' : 'ease-in'} ${shown ? timing.inDelay : timing.outDelay}ms`
    : undefined;

/** Whether the scene should be in its shown state now, which the transitions above run to and from */
export const useSceneShown = ({
  animate,
  appear = true,
  visible = true,
}: Pick<SceneProps, 'animate' | 'appear' | 'visible'>) => {
  const [mounted, setMounted] = useState(!appear);
  useEffect(() => {
    if (mounted) return;
    // Let the hidden state paint first so the enter transitions have something to start from
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setMounted(true));
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

  return visible && (mounted || !animate);
};
