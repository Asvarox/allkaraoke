import Typography from '~/modules/elements/akui/primitives/typography';
import { cn } from '~/utils/cn';

import { fluidText } from './fluid-text';
import { NoteBar } from './note-bar';
import useGrowth from './use-growth';

interface Props {
  /** What the columns count, for screen readers */
  label: string;
  /** `label` is the full name shown on hover, `tick` what fits under the column (if anything) */
  items: Array<{ label: string; tick?: string; value: number }>;
}

/** As many as leave room for a number over each */
const MAX_LABELLED = 12;
const NOTE_HEIGHT = 'max(0.5rem, min(7cqh, 3.6cqw))';

/** How something spread over time: a line of notes, the higher the more, with a gold one at the top */
export function Columns({ label, items }: Props) {
  const growth = useGrowth();
  const max = Math.max(1, ...items.map(({ value }) => value));
  const peak = items.findIndex(({ value }) => value === max);

  return (
    <ul
      aria-label={label}
      className="[container-type:size] flex min-h-36 w-full flex-1 items-stretch justify-center gap-1 lg:gap-2">
      {items.map((item, index) => {
        const isPeak = index === peak;
        return (
          <li
            key={item.label}
            title={`${item.label}: ${item.value}`}
            aria-label={`${item.label}: ${item.value}`}
            className="flex min-w-0 flex-1 flex-col items-center">
            {/* The padding is for the number over the highest note, which must not take from the height */}
            <div className="flex w-full flex-1 flex-col pt-[max(2.25rem,14cqh)]">
              <div className="relative w-full flex-1">
                <div
                  className="absolute inset-x-0 bottom-0"
                  style={{ height: `${(item.value / max) * growth * 100}%`, minHeight: NOTE_HEIGHT }}>
                  <span
                    className={cn(
                      'absolute inset-0 rounded-t-[3.5cqh] rounded-b-md bg-black/30',
                      isPeak && 'bg-black/50',
                    )}
                  />
                  <NoteBar
                    kind={item.value === 0 ? 'empty' : isPeak ? 'gold' : 'sung'}
                    height={NOTE_HEIGHT}
                    className="absolute inset-x-0 top-0"
                  />
                  {item.value > 0 && (isPeak || items.length <= MAX_LABELLED) && (
                    <Typography
                      active={isPeak}
                      className={cn(
                        'text-shadow-legible absolute bottom-full left-1/2 -translate-x-1/2 pb-1 leading-none font-bold tabular-nums',
                        isPeak
                          ? 'text-[length:max(1.5rem,min(11cqh,10cqw))]'
                          : 'text-[length:max(0.75rem,min(5.5cqh,4.4cqw))]',
                      )}>
                      {item.value}
                    </Typography>
                  )}
                </div>
              </div>
            </div>
            <Typography
              className={cn(
                'text-shadow-legible h-[1.75em] pt-[0.5em] leading-none whitespace-nowrap',
                fluidText.label,
              )}>
              {item.tick}
            </Typography>
          </li>
        );
      })}
    </ul>
  );
}
