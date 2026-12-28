import { goldFillBase } from '~/modules/game-engine/drawing/styles';

const GOLD = goldFillBase.toHexString();

// Seconds
const SALVO_EVERY = 7;
const LAUNCH_GAP = [0.15, 0.35] as const;
const DISTANT_LAUNCH_GAP = [3.6, 5.6] as const;

// The explosions copy the look of the tsParticles fireworks: flat, dense stars of thin dashes in one hue,
// which shoot out fast, stop in the air and are gone in about half a second
const SPARKS_PER_EXPLOSION = 150;
const SPARK_WIDTH = 2;
/** How quickly the air stops the sparks: 5% of the speed is lost in every 1/60 s */
const SPARK_DRAG = 3.08;
const SPARK_MIN_LIFE = 0.5;
const SPARK_MIN_ALPHA = 0.1;

interface Rocket {
  x: number;
  y: number;
  startY: number;
  targetY: number;
  drift: number;
  age: number;
  duration: number;
}

interface Spark {
  x: number;
  y: number;
  angle: number;
  speed: number;
  age: number;
  /** Opacity lost every second */
  fade: number;
  halfLength: number;
  color: string;
}

const between = (min: number, max: number) => min + Math.random() * (max - min);

export interface FireworksShowOptions {
  width: number;
  height: number;
  /** Fraction of the full number of sparks */
  density: number;
  /** Small and calm, for the ones going off in the background */
  distant?: boolean;
}

/** Simulates and draws the fireworks. It clears every frame, so the canvas stays transparent over the game. */
export default class FireworksShow {
  private rockets: Rocket[] = [];
  private sparks: Spark[] = [];
  private untilLaunch = 0.4;
  private untilSalvo = SALVO_EVERY;
  private scale: number;
  private sparkScale: number;

  public constructor(private options: FireworksShowOptions) {
    this.scale = Math.min(1.6, Math.max(0.55, Math.min(options.width, options.height) / 720));
    // Smaller explosions on phones, but not larger ones on big screens
    this.sparkScale = Math.min(1, this.scale);
    if (options.distant) {
      this.scale *= 0.5;
      this.sparkScale *= 0.5;
    }
  }

  /** Bursts right at midnight, without waiting for the first rockets to climb */
  public open = () => {
    const { width, height } = this.options;
    [0.22, 0.5, 0.78].forEach((position, index) =>
      this.explode(width * position, height * (index === 1 ? 0.24 : 0.34)),
    );
    this.salvo();
  };

  public resize = (options: FireworksShowOptions) => {
    this.options = options;
  };

  public update = (dt: number, launching: boolean) => {
    if (launching) {
      this.untilLaunch -= dt;
      this.untilSalvo -= dt;
      if (this.untilLaunch <= 0) {
        this.launch();
        // Half of the time in pairs, so the calm background ones don't feel mechanical
        if (this.options.distant && Math.random() < 0.5) this.launch();
        const [shortest, longest] = this.options.distant ? DISTANT_LAUNCH_GAP : LAUNCH_GAP;
        this.untilLaunch = between(shortest, longest);
      }
      if (this.untilSalvo <= 0 && !this.options.distant) {
        this.salvo();
        this.untilSalvo = SALVO_EVERY;
      }
    }

    this.rockets = this.rockets.filter((rocket) => {
      rocket.age += dt;
      const progress = Math.min(1, rocket.age / rocket.duration);
      rocket.y = rocket.startY + (rocket.targetY - rocket.startY) * (1 - (1 - progress) ** 2);
      rocket.x += rocket.drift * dt;
      if (progress < 1) return true;
      this.explode(rocket.x, rocket.y);
      return false;
    });

    const slowdown = Math.exp(-SPARK_DRAG * dt);
    this.sparks = this.sparks.filter((spark) => {
      spark.age += dt;
      spark.speed *= slowdown;
      spark.x += Math.cos(spark.angle) * spark.speed * dt;
      spark.y += Math.sin(spark.angle) * spark.speed * dt;
      return spark.age < SPARK_MIN_LIFE || 1 - spark.age * spark.fade > SPARK_MIN_ALPHA;
    });
  };

  public draw = (ctx: CanvasRenderingContext2D) => {
    const { width, height } = this.options;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    this.rockets.forEach(({ x, y, drift, startY, age, duration }) => {
      const tail = Math.min(startY - y, 60 * this.scale * (1 - (age / duration) * 0.7));
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5 * this.scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - drift * 0.08, y + tail);
      ctx.stroke();
    });

    ctx.lineWidth = SPARK_WIDTH * this.sparkScale;
    this.sparks.forEach(({ x, y, angle, age, fade, halfLength, color }) => {
      const dx = Math.cos(angle) * halfLength;
      const dy = Math.sin(angle) * halfLength;
      ctx.globalAlpha = Math.max(SPARK_MIN_ALPHA, 1 - age * fade);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    });

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  private salvo = () => {
    const { width } = this.options;
    [0.15, 0.32, 0.5, 0.68, 0.85].forEach((position) => this.launch(width * position));
  };

  private launch = (x = this.options.width * between(0.12, 0.88)) => {
    const { height } = this.options;
    this.rockets.push({
      x,
      y: height,
      startY: height,
      // Kept to the upper half, so the lyrics at the bottom stay readable
      targetY: height * between(0.12, 0.45),
      drift: between(-40, 40) * this.scale,
      age: 0,
      duration: between(0.8, 1.3),
    });
  };

  private explode = (x: number, y: number) => {
    const hue = between(0, 360);
    const count = Math.round(SPARKS_PER_EXPLOSION * this.options.density);
    // Varies the size between the explosions, and leaves the fastest sparks well ahead of the rest
    const maxBoost = between(1.5, 2.4);

    for (let index = 0; index < count; index++) {
      this.sparks.push({
        x,
        y,
        angle: between(0, Math.PI * 2),
        speed: between(300, 750) * between(1, maxBoost) * this.sparkScale,
        age: 0,
        fade: between(1.2, 2.4),
        halfLength: between(5, 10) * this.sparkScale,
        color: `hsl(${hue} ${between(70, 100)}% ${between(50, 90)}%)`,
      });
    }
  };
}
