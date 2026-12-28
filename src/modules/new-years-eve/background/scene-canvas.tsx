import { useEffect, useRef } from 'react';

import useViewportSize from '~/modules/hooks/use-viewport-size';

/** Draws one frame on a cleared canvas. `dt` is the number of seconds since the previous one */
export type Paint = (ctx: CanvasRenderingContext2D, seconds: number, dt: number) => void;

interface Props {
  /** Otherwise only a single still frame is drawn */
  animate: boolean;
  /** Must be defined outside of the component; called again when the size changes */
  createPaint: (width: number, height: number) => Paint;
}

export default function SceneCanvas({ animate, createPaint }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = useViewportSize();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !width || !height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const paint = createPaint(width, height);
    const draw = (seconds: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      paint(ctx, seconds, dt);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    if (!animate) {
      draw(0, 0);
      return;
    }

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      // Clamped so a backgrounded tab doesn't make everything jump at once on return
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
      last = now;
      draw(now / 1000, dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(frame);
  }, [width, height, animate, createPaint]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}
