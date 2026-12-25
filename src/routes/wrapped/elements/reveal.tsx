import { motion } from 'motion/react';
import { PropsWithChildren } from 'react';
import CountUp from 'react-countup';

import Typography from '~/modules/elements/akui/primitives/typography';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { cn } from '~/utils/cn';

import { fluidText } from './fluid-text';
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

/** A sentence under what the slide shows */
export function Caption({ after = 0.6, children }: Omit<Props, 'className'>) {
  return (
    <Reveal after={after} className="shrink-0 text-center">
      <Typography as="p" className={cn('text-shadow-legible leading-snug text-balance', fluidText.body)}>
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
