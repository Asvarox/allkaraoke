import Typography from '~/modules/elements/akui/primitives/typography';
import { InfoTile, TileLabel } from '~/routes/history/breakdown/tiles';
import { cn } from '~/utils/cn';

import { Reveal } from './reveal';

export type Stat = [label: string, value: string];

interface Props {
  stats: Stat[];
  after?: number;
  /** Smaller values, for a slide with more than one row of tiles */
  compact?: boolean;
}

/** A row of tiles on a wide screen, two in a row on a narrow one */
export function StatTiles({ stats, after = 0.4, compact }: Props) {
  return (
    <div className="grid w-full grid-cols-2 gap-3 md:auto-cols-fr md:grid-flow-col md:grid-cols-none lg:gap-4">
      {stats.map(([label, value], index) => (
        // The values can be singers' names, which session recordings leave out
        <Reveal key={label} after={after + index * 0.12} className="ph-no-capture grid min-w-0">
          <InfoTile className="@container justify-between">
            <TileLabel>{label}</TileLabel>
            {/* Unlike the history's tiles, wraps rather than cuts a long title or name short */}
            <Typography
              title={value}
              className={cn(
                'text-md line-clamp-2 leading-tight text-balance @[8rem]:text-lg',
                !compact && '@[12rem]:text-xl',
              )}>
              <strong>{value}</strong>
            </Typography>
          </InfoTile>
        </Reveal>
      ))}
    </div>
  );
}
