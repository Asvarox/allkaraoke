import { ReactNode } from 'react';

import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { cn } from '~/utils/cn';

import { fluidText } from './fluid-text';
import { NoteMeter } from './note-bar';
import { Reveal } from './reveal';
import useGrowth from './use-growth';

interface Props {
  items: Array<{ name: string; icon?: ReactNode; subtitle?: string; value: number }>;
  /** What the values count */
  unit: (value: number) => string;
}

/** The scoreboards' rows grown to fill the screen, with a note as long as the value */
export function RankList({ items, unit }: Props) {
  const growth = useGrowth(0.2);
  const max = Math.max(...items.map(({ value }) => value));

  return (
    <ol className="phone:landscape:gap-1 flex min-h-0 w-full flex-1 flex-col justify-center-safe gap-2 lg:gap-3">
      {items.map(({ name, icon, subtitle, value }, index) => (
        <li key={name} className="phone:landscape:min-h-9 max-h-[20dvh] min-h-12 flex-1">
          <Reveal after={index * 0.15} className="h-full">
            <Box
              className={cn(
                'typography h-full w-full flex-row flex-wrap content-center items-center gap-x-3 gap-y-2 px-3 text-left lg:gap-x-6 lg:px-6',
                index === 0 && 'subtle-focus bg-black/60',
              )}>
              <span
                className={cn('text-active w-[1ch] shrink-0 text-right font-bold tabular-nums', fluidText.subtitle)}>
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col landscape:w-[30%] landscape:flex-none">
                <span
                  className={cn('flex min-w-0 items-center gap-[0.4em] leading-tight font-bold', fluidText.subtitle)}>
                  {icon}
                  <span className="truncate">{name}</span>
                </span>
                {subtitle && (
                  <span
                    className={cn(
                      'phone:landscape:hidden truncate leading-tight opacity-80 portrait:[@media(max-height:38rem)]:hidden',
                      fluidText.label,
                    )}>
                    {subtitle}
                  </span>
                )}
              </span>
              <span className="portrait:order-last portrait:basis-full landscape:flex-1">
                <NoteMeter
                  kind={index === 0 ? 'gold' : 'sung'}
                  share={(value / max) * growth}
                  height="clamp(0.75rem, 3.6vmin, 2.25rem)"
                />
              </span>
              <span
                className={cn(
                  'flex shrink-0 items-baseline justify-end gap-[0.4em] leading-tight landscape:min-w-[24vmin]',
                  fluidText.label,
                )}>
                <Typography active className={cn('leading-none font-bold tabular-nums', fluidText.title)}>
                  {formatter.format(value)}
                </Typography>
                {unit(value)}
              </span>
            </Box>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}
