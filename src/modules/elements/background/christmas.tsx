import { useEffect, useState } from 'react';

import ChristmasSnow from '~/modules/elements/background/christmas-snow';
import { cn } from '~/utils/cn';

const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 320;

const hill = (baseY: number, amplitude: number, waves: number, offset: number) => {
  const points: string[] = [];
  for (let x = 0; x <= VIEW_WIDTH; x += 20) {
    const y =
      baseY -
      Math.sin((x / VIEW_WIDTH) * Math.PI * waves + offset) * amplitude -
      Math.sin((x / VIEW_WIDTH) * Math.PI * waves * 2.7 + offset * 2) * amplitude * 0.35;
    points.push(`${x},${y.toFixed(1)}`);
  }
  return `M0,${VIEW_HEIGHT} L${points.join(' L')} L${VIEW_WIDTH},${VIEW_HEIGHT} Z`;
};

const farHill = hill(272, 22, 3, 0.6);
const midHill = hill(292, 16, 2, 2.1);
const frontDrift = hill(312, 10, 4, 4.2);

// Enter: sky fades in, then the aurora, moon and stars, snow starts and the ground scrolls up. Exit runs backwards.
interface Timing {
  duration: number;
  inDelay: number;
  outDelay: number;
}
const SKY: Timing = { duration: 400, inDelay: 0, outDelay: 470 };
const GLOW: Timing = { duration: 470, inDelay: 200, outDelay: 200 };
const GROUND: Timing = { duration: 430, inDelay: 400, outDelay: 0 };
const EXIT_DURATION = SKY.outDelay + SKY.duration;

const transition = (animate: boolean, shown: boolean, property: string, timing: Timing) =>
  animate
    ? `${property} ${timing.duration}ms ${shown ? 'ease-out' : 'ease-in'} ${shown ? timing.inDelay : timing.outDelay}ms`
    : undefined;

interface Props {
  animate: boolean;
  /** Play the enter transition on mount; otherwise start fully shown. */
  appear?: boolean;
  /** Toggling it plays the enter/exit transition (when animated). */
  visible?: boolean;
  /** The sky fully covers whatever is underneath. */
  onEntered?: () => void;
  /** The exit transition finished, snow included. */
  onExited?: () => void;
}

export const ChristmasBackground = ({ animate, appear = true, visible = true, onEntered, onExited }: Props) => {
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
  const shown = visible && (mounted || !animate);

  return (
    <div data-test="christmas-background" className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to bottom, #030b24 0%, #071a45 45%, #0f2f66 78%, #1b4682 100%)',
          opacity: shown ? 1 : 0,
          transition: transition(animate, shown, 'opacity', SKY),
        }}
        onTransitionEnd={(e) => {
          if (shown && e.target === e.currentTarget) onEntered?.();
        }}
      />
      <div
        className="absolute inset-0"
        style={{ opacity: shown ? 1 : 0, transition: transition(animate, shown, 'opacity', GLOW) }}>
        {/* Aurora glows in the festive red and green */}
        <div
          className={cn(
            'absolute -top-1/4 -left-1/4 h-[80vh] w-[90vw] rounded-full opacity-50 blur-[90px]',
            animate && 'animate-[christmasAurora_28s_ease-in-out_infinite]',
          )}
          style={{ background: 'radial-gradient(closest-side, rgba(44,170,90,0.75), rgba(44,170,90,0))' }}
        />
        <div
          className={cn(
            'absolute top-[5%] -right-1/4 h-[70vh] w-[70vw] rounded-full opacity-50 blur-[100px]',
            animate && 'animate-[christmasAurora_34s_ease-in-out_infinite_reverse]',
          )}
          style={{ background: 'radial-gradient(closest-side, rgba(200,40,60,0.7), rgba(200,40,60,0))' }}
        />
        {/* Moon */}
        <div
          className="absolute top-[9%] right-[12%] aspect-square w-[clamp(3.5rem,7vw,8rem)] rounded-full"
          style={{
            background: 'radial-gradient(circle at 38% 35%, #fffdf2, #f3ead0 55%, #d9cfae)',
            boxShadow: '0 0 60px 18px rgba(255,244,214,0.22), 0 0 180px 60px rgba(255,244,214,0.10)',
          }}
        />
      </div>
      <ChristmasSnow animate={animate} active={shown} minSettleTime={EXIT_DURATION} onSettled={onExited} />
      <svg
        className="absolute bottom-0 left-0 h-[36vh] min-h-48 w-full"
        style={{
          transform: shown ? 'translateY(0)' : 'translateY(100%)',
          transition: transition(animate, shown, 'transform', GROUND),
        }}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true">
        <defs>
          <linearGradient id="xmas-snow-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8fb0dc" />
            <stop offset="1" stopColor="#5d7fb3" />
          </linearGradient>
          <linearGradient id="xmas-snow-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f4f8ff" />
            <stop offset="1" stopColor="#bcd0ee" />
          </linearGradient>
        </defs>
        <path d={farHill} fill="url(#xmas-snow-far)" opacity="0.85" />
        <path d={midHill} fill="#c9daf2" />
        <path d={frontDrift} fill="url(#xmas-snow-near)" />
      </svg>
    </div>
  );
};
