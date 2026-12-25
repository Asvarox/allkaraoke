import { motion } from 'motion/react';
import { PropsWithChildren } from 'react';
import CountUp from 'react-countup';

import Typography from '~/modules/elements/akui/primitives/typography';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { cn } from '~/utils/cn';

import { useStill } from './still-context';

interface Props extends PropsWithChildren {
  /** Seconds since the slide showed */
  after?: number;
  className?: string;
}

export function Reveal({ after = 0, className, children }: Props) {
  return (
    <motion.div
      className={className}
      initial={useStill() ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: after, duration: 0.35, ease: 'easeOut' }}>
      {children}
    </motion.div>
  );
}

/** The one value a slide is about */
export function Hero({ className, children }: Omit<Props, 'after'>) {
  return (
    <Typography
      as="p"
      active
      className={cn(
        'text-shadow-legible text-center text-3xl leading-tight font-bold text-balance tabular-nums lg:text-5xl',
        className,
      )}>
      {children}
    </Typography>
  );
}

/** A sentence under what the slide shows */
export function Caption({ after = 0.6, children }: Omit<Props, 'className'>) {
  return (
    <Reveal after={after} className="max-w-3xl text-center">
      <Typography as="p" className="text-md leading-snug text-pretty">
        {children}
      </Typography>
    </Reveal>
  );
}

/** A number that counts up as the slide shows */
export function Count({ to }: { to: number }) {
  if (useStill()) return formatter.format(to);
  return <CountUp end={to} duration={1.2} formattingFn={(value: number) => formatter.format(value)} />;
}
