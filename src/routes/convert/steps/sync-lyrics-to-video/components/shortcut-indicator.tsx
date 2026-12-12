import { cloneElement, ReactElement, ReactNode } from 'react';

import isE2E from '~/modules/utils/is-e2-e';
import { cn } from '~/utils/cn';

interface Props {
  shortcutKey: string;
  children: ReactElement<{ className?: string; children?: ReactNode }>;
}

// Rendered inside the child (not portaled) so it follows its layout and hides with it
export default function ShortcutIndicator({ shortcutKey, children }: Props) {
  if (isE2E()) {
    return children;
  }

  return cloneElement(
    children,
    { className: cn(children.props.className, 'relative') },
    children.props.children,
    <span
      aria-hidden
      className="pointer-events-none absolute top-full right-0 z-10 -mt-1.5 translate-x-[5px] rounded bg-gray-700/90 px-2 py-1 text-[11px] leading-tight font-medium whitespace-nowrap text-white normal-case max-sm:hidden">
      {shortcutKey}
    </span>,
  );
}
