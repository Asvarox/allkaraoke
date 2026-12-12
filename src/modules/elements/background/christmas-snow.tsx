import { useEffect, useRef } from 'react';

import useViewportSize from '~/modules/hooks/use-viewport-size';

interface Flake {
  x: number;
  y: number;
  // 0 (far) – 1 (near): drives size, speed, opacity and sway, which gives the parallax depth
  z: number;
  phase: number;
  // Inactive flakes wait off-screen; they only (re)spawn at the top while it's snowing
  active: boolean;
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

// Enter/exit timeline (ms from when `active` changes)
const STARS_IN_DELAY = 270;
const STARS_IN_DURATION = 500;
const SNOW_START_DELAY = 0;
// Fraction of the screen height above the top edge where new flakes spawn

const STARS_OUT_DELAY = 200;
const STARS_OUT_DURATION = 400;
const SNOW_IN_DURATION = 200;
const SNOW_OUT_DURATION = 600;

interface Props {
  animate: boolean;
  /** Whether it should be snowing and the stars should be out. */
  active: boolean;
  /** Earliest time (ms after deactivation) `onSettled` may fire, so it doesn't beat the rest of the exit. */
  minSettleTime?: number;
  /** Called once the stars and snow faded out after deactivation. */
  onSettled?: () => void;
}

export default function ChristmasSnow({ animate, active, minSettleTime = 0, onSettled }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height } = useViewportSize();
  const stateRef = useRef({ active, changedAt: 0, minSettleTime, onSettled, settled: false });

  useEffect(() => {
    const state = stateRef.current;
    if (state.active !== active) {
      state.changedAt = performance.now();
      state.settled = false;
    }
    Object.assign(state, { active, minSettleTime, onSettled });
  }, [active, minSettleTime, onSettled]);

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
    // A resize while snowing starts mid-snowfall; otherwise the snowfall starts from the top
    const { active: isActive, changedAt } = stateRef.current;
    const initiallySnowing = isActive && (!animate || performance.now() - changedAt >= SNOW_START_DELAY);
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: initiallySnowing ? Math.random() * height : -height,
      z: Math.pow(Math.random(), 1.6),
      phase: Math.random() * Math.PI * 2,
      active: initiallySnowing,
    }));
    const stars: Star[] = Array.from({ length: Math.round(flakeCount * 0.6) }, () => ({
      x: Math.random() * width,
      y: Math.pow(Math.random(), 1.4) * height * 0.6,
      size: 2 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.8,
    }));

    let wind = 0;
    let starsAlpha = initiallySnowing ? 1 : 0;
    let snowAlpha = initiallySnowing ? 1 : 0;
    const draw = (time: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      const seconds = time / 1000;
      const state = stateRef.current;
      const elapsed = time - state.changedAt;
      const snowing = state.active && elapsed >= SNOW_START_DELAY;

      if (state.active && elapsed >= STARS_IN_DELAY) {
        starsAlpha = Math.min(1, starsAlpha + (dt * 1000) / STARS_IN_DURATION);
      } else if (!state.active && elapsed >= STARS_OUT_DELAY) {
        starsAlpha = Math.max(0, starsAlpha - (dt * 1000) / STARS_OUT_DURATION);
      }
      // In-flight flakes keep falling while the whole snowfall fades out
      snowAlpha = snowing
        ? Math.min(1, snowAlpha + (dt * 1000) / SNOW_IN_DURATION)
        : state.active
          ? snowAlpha
          : Math.max(0, snowAlpha - (dt * 1000) / SNOW_OUT_DURATION);
      // Once gone, park every flake so the next snowfall starts from the top again
      if (!snowAlpha && !state.active) flakes.forEach((flake) => (flake.active = false));

      if (starsAlpha > 0)
        stars.forEach((star) => {
          const twinkle = 0.35 + 0.65 * Math.pow((1 + Math.sin(seconds * star.speed + star.phase)) / 2, 2);
          ctx.globalAlpha = twinkle * starsAlpha;
          ctx.drawImage(starSprite, star.x - star.size / 2, star.y - star.size / 2, star.size, star.size);
        });

      // Slow, gentle gusts so the whole snowfall drifts together now and then
      wind = Math.sin(seconds / 7) * 18 + Math.sin(seconds / 2.3) * 6;
      flakes.forEach((flake) => {
        const radius = 1 + flake.z * 3.4;
        if (!flake.active) {
          if (!snowing) return;
          // Stagger the spawn heights so the snowfall front drifts down instead of appearing as a wall
          flake.active = true;
          flake.y = -radius - Math.random() * height;
          flake.x = Math.random() * width;
        }
        flake.y += (18 + flake.z * 55) * dt;
        flake.x += (wind * (0.4 + flake.z) + Math.sin(seconds * (0.6 + flake.z) + flake.phase) * 14) * dt;
        if (flake.y - radius > height) {
          if (!snowing) {
            flake.active = false;
            return;
          }
          flake.y = -radius;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + radius) flake.x = -radius;
        if (flake.x < -radius) flake.x = width + radius;

        ctx.globalAlpha = (0.3 + flake.z * 0.65) * snowAlpha;
        ctx.drawImage(flakeSprite, flake.x - radius * 2, flake.y - radius * 2, radius * 4, radius * 4);
      });
      ctx.globalAlpha = 1;

      if (!state.active && !state.settled && !snowAlpha && !starsAlpha && elapsed >= state.minSettleTime) {
        state.settled = true;
        state.onSettled?.();
      }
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
