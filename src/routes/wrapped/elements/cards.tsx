import { PropsWithChildren, ReactNode } from 'react';

import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { TileLabel } from '~/routes/history/breakdown/tiles';
import { cn } from '~/utils/cn';
import { twx } from '~/utils/twx';

import fitFontSize from './fit-font-size';
import { fluidText } from './fluid-text';
import { Reveal } from './reveal';

/** The app's panel, as a size container: what is inside takes its size from the panel */
export const Card = twx(
  Box,
)`phone:landscape:py-1.5 [container-type:size] h-full w-full gap-1 border border-white/10 p-3 lg:px-6`;

/** Two halves: next to each other on a wide screen, one under the other on a tall one */
export const Halves = twx.div`grid min-h-0 w-full flex-1 gap-3 lg:gap-4 portrait:grid-rows-[2fr_3fr] landscape:grid-cols-2`;

interface HeroProps extends PropsWithChildren {
  /** The text in its final form, which the size is made for */
  text: string;
  /** What the number counts */
  unit?: ReactNode;
}

/** The one value a slide is about, as big as its card lets it */
export function HeroCard({ text, unit, children = text }: HeroProps) {
  return (
    <Card>
      <Hero text={text}>{children}</Hero>{' '}
      {unit && (
        <Typography className="text-[length:clamp(1.25rem,13cqh,5rem)] leading-tight font-bold">{unit}</Typography>
      )}
    </Card>
  );
}

export function Hero({ text, height, children = text }: Omit<HeroProps, 'unit'> & { height?: string }) {
  return (
    <Typography
      active
      className="text-shadow-legible text-center leading-[1.1] font-bold text-balance tabular-nums"
      style={{ fontSize: fitFontSize(text, { height, minLength: 4 }) }}>
      {children}
    </Typography>
  );
}

export type Stat = [label: string, value: string];

/** Shorter values all get the size of one this long, so a row of them looks even */
const EVEN_LENGTH = 7;

/** What a tile's label leaves of its height */
const UNDER_LABEL = 'min(100cqh - clamp(0.75rem, 2.1vmin, 1.5rem) * 1.25 - 0.25rem, 62cqh)';

/** The grid is up to the slide, through `className` */
export function StatTiles({ stats, after = 0.4, className }: { stats: Stat[]; after?: number; className?: string }) {
  return (
    <div className={cn('grid min-h-0 w-full auto-rows-fr gap-3 lg:gap-4', className)}>
      {stats.map(([label, value], index) => (
        // The values can be singers' names, which session recordings leave out
        <Reveal key={label} after={after + index * 0.12} className="ph-no-capture min-h-14 min-w-0">
          <Card className="items-start py-2 text-left lg:py-3">
            <TileLabel className={cn('leading-tight max-[22.5rem]:tracking-normal', fluidText.label)}>
              {label}
            </TileLabel>
            <Typography
              active
              title={value}
              // A low tile has room for one line, and the padding keeps the clamp off the descenders
              className="my-auto line-clamp-3 max-w-full pb-[0.1em] leading-[1.1] font-bold text-balance [@container(max-height:3.4rem)]:block [@container(max-height:3.4rem)]:truncate"
              style={{ fontSize: `min(6rem, ${fitFontSize(value, { height: UNDER_LABEL, minLength: EVEN_LENGTH })})` }}>
              {value}
            </Typography>
          </Card>
        </Reveal>
      ))}
    </div>
  );
}
