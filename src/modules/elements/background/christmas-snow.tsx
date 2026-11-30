import { useEffect, useRef } from 'react';

import useViewportSize from '~/modules/hooks/use-viewport-size';

interface Flake {
  x: number;
  y: number;
  // 0 (far) – 1 (near): drives size, speed, opacity and sway, which gives the parallax depth
  z: number;
  phase: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
}

const createSprite = (size: number, stops: Array<[number, string]>) => {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return sprite;
};

interface Props {
  animate: boolean;
}

export default function ChristmasSnow({ animate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = useViewportSize();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !width || !height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const flakeSprite = createSprite(32, [
      [0, 'rgba(255,255,255,1)'],
      [0.45, 'rgba(255,255,255,0.85)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    const starSprite = createSprite(16, [
      [0, 'rgba(255,250,230,1)'],
      [0.3, 'rgba(255,245,215,0.6)'],
      [1, 'rgba(255,245,215,0)'],
    ]);

    const flakeCount = Math.round(Math.min(220, Math.max(60, (width * height) / 9000)));
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.pow(Math.random(), 1.6),
      phase: Math.random() * Math.PI * 2,
    }));
    const stars: Star[] = Array.from({ length: Math.round(flakeCount * 0.6) }, () => ({
      x: Math.random() * width,
      y: Math.pow(Math.random(), 1.4) * height * 0.6,
      size: 2 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.8,
    }));

    let wind = 0;
    const draw = (time: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      const seconds = time / 1000;

      stars.forEach((star) => {
        ctx.globalAlpha = 0.35 + 0.65 * Math.pow((1 + Math.sin(seconds * star.speed + star.phase)) / 2, 2);
        ctx.drawImage(starSprite, star.x - star.size / 2, star.y - star.size / 2, star.size, star.size);
      });

      // Slow, gentle gusts so the whole snowfall drifts together now and then
      wind = Math.sin(seconds / 7) * 18 + Math.sin(seconds / 2.3) * 6;
      flakes.forEach((flake) => {
        const radius = 1 + flake.z * 3.4;
        flake.y += (18 + flake.z * 55) * dt;
        flake.x += (wind * (0.4 + flake.z) + Math.sin(seconds * (0.6 + flake.z) + flake.phase) * 14) * dt;
        if (flake.y - radius > height) {
          flake.y = -radius;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + radius) flake.x = -radius;
        if (flake.x < -radius) flake.x = width + radius;

        ctx.globalAlpha = 0.3 + flake.z * 0.65;
        ctx.drawImage(flakeSprite, flake.x - radius * 2, flake.y - radius * 2, radius * 4, radius * 4);
      });
      ctx.globalAlpha = 1;
    };

    if (!animate) {
      draw(0, 0);
      return;
    }

    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      // Clamp so a backgrounded tab doesn't make every flake jump at once on return
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      draw(now, dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(frame);
  }, [width, height, animate]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />;
}
