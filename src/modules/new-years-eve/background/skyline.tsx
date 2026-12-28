import createSprite from '~/modules/elements/background/create-sprite';
import { GLOW, GROUND, sceneTransition } from '~/modules/elements/background/scene-transition';
import { goldFillBase } from '~/modules/game-engine/drawing/styles';
import SceneCanvas, { Paint } from '~/modules/new-years-eve/background/scene-canvas';
import TowerClock from '~/modules/new-years-eve/background/tower-clock';
import FireworksShow from '~/modules/new-years-eve/fireworks-show';
import { cn } from '~/utils/cn';

const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 320;
const CLOCK = { x: 1185, width: 62, height: 236 };
const CLOCK_MIDDLE = CLOCK.x + CLOCK.width / 2;
const CLOCK_POSITION = `${(CLOCK_MIDDLE / VIEW_WIDTH) * 100}%`;

/** The same numbers every time, so the city doesn't change between renders */
const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

const createCity = (seed: number, minHeight: number, maxHeight: number, litChance: number) => {
  const random = createRandom(seed);
  let walls = '';
  let windows = '';
  // Drawn on a separate layer that dims now and then, as if someone was switching the lights
  let blinkingWindows = '';

  for (let x = -10; x < VIEW_WIDTH;) {
    const width = 46 + random() * 64;
    const height = minHeight + random() ** 1.5 * (maxHeight - minHeight);
    const top = VIEW_HEIGHT - height;
    const middle = x + width / 2;
    walls += `M${x},${VIEW_HEIGHT}V${top}H${x + width}V${VIEW_HEIGHT}Z`;

    const roof = random();
    if (roof < 0.22) walls += `M${x + width * 0.2},${top}v-14h${width * 0.6}v14ZM${middle - 1.5},${top - 14}v-34h3v34Z`;
    else if (roof < 0.4) walls += `M${x},${top}L${middle},${top - width * 0.45}L${x + width},${top}Z`;
    else if (roof < 0.55) walls += `M${x},${top}L${x + width},${top - 22}V${top}Z`;
    else if (roof < 0.7) walls += `M${x + width * 0.15},${top}a${width * 0.35},${width * 0.3} 0 0 1 ${width * 0.7},0Z`;

    for (let windowY = top + 12; windowY < VIEW_HEIGHT - 12; windowY += 15) {
      for (let windowX = x + 9; windowX < x + width - 11; windowX += 12) {
        if (random() > litChance) continue;
        const pane = `M${windowX.toFixed(1)},${windowY.toFixed(1)}h5v7h-5Z`;
        if (random() < 0.25) blinkingWindows += pane;
        else windows += pane;
      }
    }
    x += width + (random() < 0.3 ? random() * 14 : -1);
  }

  return { walls, windows, blinkingWindows };
};

const farCity = createCity(2027, 90, 210, 0.16);
const nearCity = createCity(31, 40, 150, 0.4);

const createPaint = (width: number, height: number): Paint => {
  const show = new FireworksShow({ width, height, density: 0.5, distant: true });
  const starSprite = createSprite(16, [
    [0, 'rgba(255,250,230,1)'],
    [0.3, 'rgba(255,245,215,0.6)'],
    [1, 'rgba(255,245,215,0)'],
  ]);
  const stars = Array.from({ length: Math.round(Math.min(120, (width * height) / 14_000)) }, () => ({
    x: Math.random() * width,
    y: Math.random() ** 1.6 * height * 0.55,
    size: 2 + Math.random() * 4,
    phase: Math.random() * Math.PI * 2,
    speed: 0.6 + Math.random() * 1.8,
  }));

  return (ctx, seconds, dt) => {
    show.update(dt, true);
    show.draw(ctx);
    stars.forEach(({ x, y, size, phase, speed }) => {
      ctx.globalAlpha = 0.3 + 0.7 * ((1 + Math.sin(seconds * speed + phase)) / 2) ** 2;
      ctx.drawImage(starSprite, x - size / 2, y - size / 2, size, size);
    });
  };
};

// Keeps the proportions, so narrow screens show only a part of the city. It's the part around the clock, as the
// clock is as far from the edge of the screen as it is from the edge of the city
const citySvg = {
  className: 'absolute bottom-0 aspect-[5/1] h-full max-w-none min-w-full',
  style: { left: CLOCK_POSITION, transform: `translateX(-${CLOCK_POSITION})` },
  viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
  preserveAspectRatio: 'xMidYMax slice',
  'aria-hidden': true,
};

interface Props {
  animate: boolean;
  shown: boolean;
}

/** A city at night, with a clock tower telling the time and small fireworks going off far behind it */
export default function Skyline({ animate, shown }: Props) {
  const clockTop = VIEW_HEIGHT - CLOCK.height;

  return (
    <>
      <div
        className="absolute inset-0"
        style={{ opacity: shown ? 1 : 0, transition: sceneTransition(animate, shown, 'opacity', GLOW) }}>
        <SceneCanvas animate={animate} createPaint={createPaint} />
      </div>
      <div
        className="absolute bottom-0 left-0 h-[38vh] min-h-48 w-full"
        style={{
          transform: shown ? 'translateY(0)' : 'translateY(100%)',
          transition: sceneTransition(animate, shown, 'transform', GROUND),
        }}>
        <svg {...citySvg}>
          <defs>
            <linearGradient id="new-year-city-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3d2a78" />
              <stop offset="1" stopColor="#6d3a86" />
            </linearGradient>
            <linearGradient id="new-year-city-near" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#120d33" />
              <stop offset="1" stopColor="#080617" />
            </linearGradient>
          </defs>
          <path d={farCity.walls} fill="url(#new-year-city-far)" />
          <path d={farCity.windows + farCity.blinkingWindows} fill="#ffd9a0" opacity="0.45" />
          <path
            d={`M${CLOCK.x},${VIEW_HEIGHT}V${clockTop}h-5v-8h${CLOCK.width + 10}v8h-5V${VIEW_HEIGHT}Z M${CLOCK.x},${clockTop - 8}L${CLOCK_MIDDLE},${clockTop - 62}L${CLOCK.x + CLOCK.width},${clockTop - 8}Z`}
            fill="#1a1244"
          />
          <TowerClock x={CLOCK_MIDDLE} y={clockTop + 32} />
          <path d={nearCity.walls} fill="url(#new-year-city-near)" />
          <path d={nearCity.windows} fill={goldFillBase.toHexString()} opacity="0.8" />
        </svg>
        <svg
          {...citySvg}
          className={cn(citySvg.className, animate && 'animate-[newYearWindows_9s_ease-in-out_infinite]')}>
          {/* Only of the near buildings, as this layer is on top of everything */}
          <path d={nearCity.blinkingWindows} fill="#ffb84d" opacity="0.9" />
        </svg>
      </div>
    </>
  );
}
