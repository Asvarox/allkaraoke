import { ReactNode } from 'react';

import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { cn } from '~/utils/cn';
import { twx } from '~/utils/twx';

export const TileLabel = twx(Typography)`text-xs font-bold tracking-widest uppercase opacity-60`;

/** A tile that only shows something, on the same panel surface as the menu's leaderboard */
export function InfoTile({
  className,
  children,
  'data-test': dataTest,
}: {
  className?: string;
  children: ReactNode;
  'data-test'?: string;
}) {
  return (
    <Box
      data-test={dataTest}
      className={cn(
        'shrink-0 items-stretch justify-start gap-1 border border-white/10 p-3 text-left sm:p-4',
        className,
      )}>
      {children}
    </Box>
  );
}

export function StatTile({
  label,
  value,
  'data-test': dataTest,
}: {
  label: string;
  value: string;
  'data-test'?: string;
}) {
  return (
    // A size down when four tiles share a narrow column, rather than cutting the value short
    <InfoTile className="@container justify-between" data-test={dataTest}>
      <TileLabel>{label}</TileLabel>
      <Typography className="truncate text-lg leading-tight @[10rem]:text-xl">
        <strong>{value}</strong>
      </Typography>
    </InfoTile>
  );
}
