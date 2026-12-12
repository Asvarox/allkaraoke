import { ReactNode, ViewTransition } from 'react';

import { PAGE_TRANSITION } from '~/modules/utils/start-view-transition';

const ON_PAGE_TRANSITION = { default: 'none', [PAGE_TRANSITION]: 'auto' };

/**
 * Gives its child a view-transition name during `startViewTransition` (page) transitions. Unlike a CSS
 * `view-transition-name`, React sees the change, so it doesn't skip a transition whose only movement is here.
 */
export default function PageViewTransition({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewTransition
      name={name}
      default="none"
      enter={ON_PAGE_TRANSITION}
      exit={ON_PAGE_TRANSITION}
      update={ON_PAGE_TRANSITION}
      share={ON_PAGE_TRANSITION}>
      {children}
    </ViewTransition>
  );
}
