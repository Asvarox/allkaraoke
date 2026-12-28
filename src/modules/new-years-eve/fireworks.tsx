import { CSSProperties, useEffect, useRef } from 'react';

import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import useViewportSize from '~/modules/hooks/use-viewport-size';
import FireworksShow from '~/modules/new-years-eve/fireworks-show';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';

// Without its own transition name the canvas would freeze while the screens crossfade
const canvasStyle: CSSProperties & { viewTransitionName?: string } = { viewTransitionName: 'new-year-fireworks' };

interface Props {
  /** Off lets the shells already in the air burn out without launching new ones */
  launching: boolean;
}

export default function Fireworks({ launching }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const showRef = useRef<FireworksShow | null>(null);
  const launchingRef = useRef(launching);
  const { width, height } = useViewportSize();
  const [graphicLevel] = useSettingValue(GraphicSetting);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    launchingRef.current = launching;
  }, [launching]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !width || !height) return;

    const isHigh = graphicLevel === 'high';
    // Streaks hide the lower resolution well, and the singing screen underneath needs the headroom
    const dpr = isHigh ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const options = { width, height, density: isHigh ? 1 : 0.4 };
    if (showRef.current) {
      showRef.current.resize(options);
    } else {
      showRef.current = new FireworksShow(options);
      // Someone joining when it's already ending would only see the opening bursts cut off
      if (launchingRef.current) showRef.current.open();
    }
    const show = showRef.current;

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      // Clamped so a backgrounded tab doesn't launch everything at once on return
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      show.update(dt, launchingRef.current);
      show.draw(ctx);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(frame);
  }, [width, height, graphicLevel, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      data-test="new-year-fireworks"
      aria-hidden="true"
      style={canvasStyle}
      className="z-toolbar pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}
