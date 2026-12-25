import { useEffect, useEffectEvent, useRef } from 'react';

import { Note, PlayerNote } from '~/interfaces';
import { BIG_NOTE_HEIGHT, NOTE_HEIGHT } from '~/modules/game-engine/drawing/calculate-data';
import drawRawNote from '~/modules/game-engine/drawing/elements/cache/elements/note';
import drawRawPlayerNote from '~/modules/game-engine/drawing/elements/cache/elements/player-note';
import drawPlayerFrequencyTrace from '~/modules/game-engine/drawing/elements/player-frequency-trace';
import Particle from '~/modules/game-engine/drawing/interfaces';
import GoldTriangle from '~/modules/game-engine/drawing/particles/gold-triangle';
import RayParticle from '~/modules/game-engine/drawing/particles/ray';
import SungTriangle from '~/modules/game-engine/drawing/particles/sung-triangle';
import styles from '~/modules/game-engine/drawing/styles';
import { randomFloat } from '~/modules/utils/random-value';
import { GraphicSetting } from '~/routes/settings/settings-state';
import { cn } from '~/utils/cn';

import { getMelody, getMelodyLength, HIGHEST_PITCH, LOWEST_PITCH, singMelody, SungPart } from './melody';
import { useStill } from './still-context';

/** Room around the lane for the glow of the note being sung, in CSS pixels */
const BLEED = 96;
/** Milliseconds before the first note is sung, while the line slides in */
const LEAD_IN = 700;
const FADE_OUT = 400;
/** How much of the line is sung in a still picture */
const STILL_PROGRESS = 0.62;
/** Between two notes, in the lane's own units */
const NOTE_GAP = 5;

interface Props {
  player: 0 | 1;
  /** Which line of the tune. A new one slides in when it changes, as in the game */
  line: number;
  /** How long the line takes to sing */
  seconds: number;
  paused?: boolean;
  className?: string;
}

/** A line of notes being sung, painted with the game's own drawing functions */
export function NoteLane({ player, line, seconds, paused = false, className }: Props) {
  const still = useStill();
  const laneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** What was on when the line changed, to fade it out */
  const lastDrawn = useRef<{ line: number; progress: number } | null>(null);
  const isPaused = useEffectEvent(() => paused);

  useEffect(() => {
    const lane = laneRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!lane || !canvas || !ctx) return;

    const outgoing = still ? null : lastDrawn.current;
    const hasEffects = !still && GraphicSetting.get() === 'high';
    let particles: Particle[] = [];
    let elapsed = 0;
    let lastTick = performance.now();
    let frame = 0;

    const draw = (delta: number) => {
      const { clientWidth, clientHeight } = lane;
      const ratio = Math.min(window.devicePixelRatio, 2);
      const width = Math.round((clientWidth + BLEED * 2) * ratio);
      const height = Math.round((clientHeight + BLEED * 2) * ratio);
      // Setting the size, even to the same one, clears and reallocates the canvas
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;

      // The lane is drawn in the game's note size and scaled to the height there is
      const scale = Math.min(1.25, Math.max(0.5, (clientHeight * 0.32) / BIG_NOTE_HEIGHT));
      const size = { width: clientWidth / scale, height: clientHeight / scale };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.setTransform(ratio * scale, 0, 0, ratio * scale, BLEED * ratio, BLEED * ratio);

      const drawLine = (which: number, progress: number, shift: number) => {
        const notes = getMelody(which, clientWidth);
        return drawNotes(ctx, notes, singMelody(notes, which, player), player, size, progress, shift);
      };

      if (outgoing && elapsed < FADE_OUT) {
        const left = 1 - elapsed / FADE_OUT;
        ctx.globalAlpha = left;
        drawLine(outgoing.line, outgoing.progress, size.width * (left - 1));
        ctx.globalAlpha = 1;
      }

      const progress = still
        ? STILL_PROGRESS
        : Math.max(0, Math.min(1, (elapsed - LEAD_IN) / (seconds * 1000 - LEAD_IN)));
      // The game's own slide-in: from the right edge, over in a blink
      const shift = still ? 0 : size.width * Math.pow(1 - Math.min(1, elapsed / 2000), 25);
      const { head, gold } = drawLine(line, progress, shift);
      lastDrawn.current = { line, progress };

      if (!hasEffects) return;
      if (delta > 0) {
        if (gold && Math.random() > 0.9) {
          const color = styles.colors.players[player].starPerfect.fill;
          particles.push(new GoldTriangle(gold.x + randomFloat(0, gold.width), gold.y + randomFloat(-10, 10), color));
        }
        if (head) {
          // Fewer and smaller than in the game, whose voice moves on faster and leaves its glow behind
          if (Math.random() > 0.6) particles.push(new RayParticle(head.x, head.y, elapsed, 0.45));
          particles.push(new SungTriangle(head.x - randomFloat(0, 50), head.y, head.color));
        }
      }
      particles.forEach((particle) => particle.tick(ctx, canvas, delta));
      particles = particles.filter((particle) => !particle.finished);
    };

    const tick = (now: number) => {
      const delta = now - lastTick;
      lastTick = now;
      // Not even drawn when paused, as the glow of the voice flickers with every frame
      if (!isPaused()) {
        elapsed += delta;
        draw(delta);
      }
      // Nothing moves anymore once the line is sung, until the next one
      if (elapsed < seconds * 1000 + 1000) frame = requestAnimationFrame(tick);
    };

    draw(0);
    if (!still) frame = requestAnimationFrame(tick);
    const resizeObserver = new ResizeObserver(() => draw(0));
    resizeObserver.observe(lane);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
    };
  }, [still, player, line, seconds]);

  return (
    <div ref={laneRef} aria-hidden data-test={`wrapped-notes-${player}`} className={cn('relative', className)}>
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute max-w-none"
        style={{ inset: -BLEED, width: `calc(100% + ${BLEED * 2}px)`, height: `calc(100% + ${BLEED * 2}px)` }}
      />
    </div>
  );
}

/** Paints the line and what is sung of it so far. Returns where the voice is, and the gold note */
function drawNotes(
  ctx: CanvasRenderingContext2D,
  notes: Note[],
  sung: SungPart[],
  player: 0 | 1,
  size: { width: number; height: number },
  progress: number,
  shift: number,
) {
  const beats = getMelodyLength(notes);
  const currentBeat = beats * progress;
  const beatWidth = size.width / beats;
  const pitchHeight = (size.height - BIG_NOTE_HEIGHT) / (HIGHEST_PITCH - LOWEST_PITCH);

  const place = (start: number, length: number, pitch: number) => ({
    x: start * beatWidth + shift,
    y: (HIGHEST_PITCH - pitch) * pitchHeight,
    width: length * beatWidth,
  });

  notes.forEach((note) => {
    const { x, y, width } = place(note.start, note.length, note.pitch);
    drawRawNote(ctx, x, y, width - NOTE_GAP, BIG_NOTE_HEIGHT, note.type, player);
  });

  let head: { x: number; y: number; color: string } | null = null;

  sung.forEach((part) => {
    const { note, start, length, distance } = part;
    const sungLength = Math.min(length, currentBeat - start);
    if (sungLength <= 0) return;

    const isDone = sungLength === length;
    const isHit = distance === 0;
    const isStar = note.type === 'star';
    const height = isHit ? BIG_NOTE_HEIGHT : NOTE_HEIGHT;
    const { x, y, width } = place(start, sungLength, note.pitch + distance);
    const endsNote = start + length === note.start + note.length;
    const drawnWidth = Math.min(width, length * beatWidth - (endsNote ? NOTE_GAP : 0));
    // The game, too, skips the first bit of a note rather than draw it as a dot
    if (drawnWidth <= height / 2.5) return;

    drawRawPlayerNote(ctx, x, y, drawnWidth, height, player, isHit, isDone && part.isPerfect, isStar);
    if (isHit) drawPlayerFrequencyTrace(ctx, x, y, drawnWidth, height, withVoice(part, sungLength));

    if (isHit && !isDone) {
      const color = isStar ? styles.colors.players[player].star.fill : styles.colors.players[player].hit.fill;
      head = { x: x + drawnWidth, y: y + height / 2, color };
    }
  });

  const star = notes.find((note) => note.type === 'star');
  const gold = star && place(star.start, star.length, star.pitch);

  return {
    head: head as { x: number; y: number; color: string } | null,
    gold: gold && { ...gold, y: gold.y + BIG_NOTE_HEIGHT / 2 },
  };
}

/** The white line of the voice within a note: comes in a little off and settles */
function withVoice({ note, start, distance, isPerfect }: SungPart, length: number): PlayerNote {
  const count = Math.max(2, Math.round(length * 12));
  const frequencyRecords = Array.from({ length: count }, (_, index) => ({
    timestamp: 0,
    frequency: 0,
    preciseDistance: 0.6 * Math.exp(-index / 4) * (note.start % 2 ? -1 : 1) + 0.22 * Math.sin(start + index / 1.7),
  }));

  return { note, start, length, distance, isPerfect, vibrato: false, frequencyRecords };
}
