import { ComponentProps, ReactNode } from 'react';

import { cn } from '~/utils/cn';

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div aria-hidden="true" className={cn('rounded-md bg-white/12 motion-safe:animate-pulse', className)} {...props} />
  );
}

/**
 * A bar standing in for a line of text, sized by that text rendered invisibly underneath: it takes
 * the text's width and, where it wraps, the height of however many lines it takes.
 */
export function SkeletonText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('grid', className)}>
      <span className="invisible col-start-1 row-start-1" aria-hidden>
        {children}
      </span>
      <Skeleton className="col-start-1 row-start-1 h-[0.9lh] w-full self-center" />
    </span>
  );
}
