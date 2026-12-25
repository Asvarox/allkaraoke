import Typography from '~/modules/elements/akui/primitives/typography';
import { cn } from '~/utils/cn';

import useGrowth from './use-growth';

interface Props {
  /** What the columns count, for screen readers */
  label: string;
  /** `label` is the full name shown on hover, `tick` what fits under the column (if anything) */
  items: Array<{ label: string; tick?: string; value: number }>;
}

/** How something spread over time, with the tallest column picked out */
export function Columns({ label, items }: Props) {
  const growth = useGrowth();
  const max = Math.max(1, ...items.map(({ value }) => value));
  const peak = items.findIndex(({ value }) => value === max);

  return (
    <ul aria-label={label} className="flex h-48 w-full items-stretch justify-center gap-1 lg:h-60 lg:gap-2">
      {items.map((item, index) => (
        <li
          key={item.label}
          title={`${item.label}: ${item.value}`}
          aria-label={`${item.label}: ${item.value}`}
          className="flex max-w-20 min-w-0 flex-1 flex-col items-center">
          {/* The margin is for the number over the tallest column, which must not take from the column's height */}
          <div className="relative mt-8 w-full flex-1 rounded-sm bg-white/5">
            <span
              className={cn('absolute inset-x-0 bottom-0 rounded-sm', index === peak ? 'bg-active' : 'bg-white/40')}
              style={{ height: `${(item.value / max) * growth * 100}%` }}
            />
            {index === peak && (
              <Typography
                active
                className="text-shadow-legible absolute bottom-full left-1/2 -translate-x-1/2 leading-tight font-bold">
                {item.value}
              </Typography>
            )}
          </div>
          <Typography className="h-6 pt-1 text-xs leading-none whitespace-nowrap opacity-70">{item.tick}</Typography>
        </li>
      ))}
    </ul>
  );
}
