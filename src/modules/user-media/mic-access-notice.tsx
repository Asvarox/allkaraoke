import { motion } from 'motion/react';
import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWindowSize } from 'react-use';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import { Menu } from '~/modules/elements/akui/menu';
import { dialogSurface } from '~/modules/elements/akui/surfaces';
import useKeyboardNav, { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import { useMicrophoneStatus } from '~/modules/user-media/hooks';
import { cn } from '~/utils/cn';

import MicAccessDeniedView from './mic-access-denied-view';

const surface = cn(dialogSurface, 'rounded-xl shadow-[0_0_2rem_1rem_rgba(0,0,0,0.6)]');
// The same timing as the menu container's view transition (index.css): the box moves over 300ms, the
// outgoing content fades over 210ms, and the incoming one fades in 90ms later
const morph = { duration: 0.3, ease: 'easeInOut' } as const;
const fadeOut = { duration: 0.21, ease: 'easeInOut' } as const;
const fadeIn = { ...fadeOut, delay: 0.09 } as const;
const PANEL_MAX_WIDTH = 640;
const VIEWPORT_MARGIN = 16;
const TOOLBAR_GAP = 8;
const TITLE = 'Allow microphone access';

// A type alias, not an interface: motion's targets need it to be indexable
type Rect = { left: number; top: number; width: number; height: number };

const rectOf = (element: Element): Rect => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** The highest the panel may reach: just under the toolbar buttons in the corner, when they're shown */
const topLimit = () => {
  const toolbar = document.querySelector('[data-toolbar]')?.getBoundingClientRect();
  return toolbar && toolbar.height > 0 ? toolbar.bottom + TOOLBAR_GAP : VIEWPORT_MARGIN;
};

interface Props {
  expanded: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  reason: ReactNode;
  register: RegisterFunc;
}

/**
 * The microphone-access instructions and the small "no access" card they fold into. One surface in
 * two sizes: dismissing the instructions shrinks them into the card over the screen that needs the
 * mic, and "Show how" grows them back out of it. No backdrop — the screen stays visible around it.
 *
 * The morph is a single fixed box in a portal, animating its real position and size (not a scale, so
 * nothing inside stretches) between the card's spot and the centred panel. Both contents sit centred
 * in it and crossfade, and being outside the page it's never clipped by a scrolling container.
 */
export default function MicAccessNotice({ expanded, onExpand, onCollapse, reason, register }: Props) {
  const status = useMicrophoneStatus();
  const cardRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const { width: viewportWidth, height: viewportHeight } = useWindowSize();

  // Where the card is, taken at the start of every morph: the box leaves from there and returns there
  const [cardRect, setCardRect] = useState<Rect | null>(null);
  const [minTop, setMinTop] = useState(VIEWPORT_MARGIN);
  // Mounted from the start of an expand until a collapse has finished shrinking back into the card
  const [floating, setFloating] = useState(expanded);
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  // Opened on its own, not from "Show how": with no click to excuse it, growing out of the card would
  // count as a layout shift, so the panel fades in where it ends up
  const [appearInPlace, setAppearInPlace] = useState(expanded);

  useLayoutEffect(() => {
    if (cardRef.current) setCardRect(rectOf(cardRef.current));
    setMinTop(topLimit());
    if (expanded) setFloating(true);
    else setAppearInPlace(false);
  }, [expanded]);

  // The panel's natural height, from an invisible copy laid out at the panel's width
  useLayoutEffect(() => {
    const element = measureRef.current;
    if (!floating || !element) return;
    const measure = () => setPanelHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [floating]);

  const { register: registerPanel } = useKeyboardNav({
    enabled: expanded,
    exclusive: true,
    onBackspace: onCollapse,
    title: TITLE,
  });

  // Centred on the card it grows out of, pushed back inside the screen (and below the toolbar) where
  // that would overflow it
  const panelWidth = Math.min(PANEL_MAX_WIDTH, viewportWidth - 2 * VIEWPORT_MARGIN);
  const panelRect: Rect | null = (() => {
    if (panelHeight === null || !cardRect) return null;
    const maxBottom = viewportHeight - VIEWPORT_MARGIN;
    const height = Math.min(panelHeight, maxBottom - minTop);
    const centreX = cardRect.left + cardRect.width / 2;
    const centreY = cardRect.top + cardRect.height / 2;
    return {
      left: clamp(centreX - panelWidth / 2, VIEWPORT_MARGIN, viewportWidth - VIEWPORT_MARGIN - panelWidth),
      top: clamp(centreY - height / 2, minTop, maxBottom - height),
      width: panelWidth,
      height,
    };
  })();

  const card = (interactive: boolean) => (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-2">
      <Icon icon="ic:round-mic-off" className="text-active shrink-0 text-3xl max-sm:hidden" />
      <div className="min-w-0 flex-1 basis-40">
        <Menu.HelpText as="div" className="font-bold">
          {status === 'declined' || status === 'blocked-by-system'
            ? 'Microphone access is blocked'
            : 'No microphone access'}
        </Menu.HelpText>
        <Menu.HelpText as="div">{reason}</Menu.HelpText>
      </div>
      <Menu.Button
        size="mini"
        fullWidth={false}
        className="shrink-0 px-4"
        {...(interactive
          ? register('mic-access-show-instructions', onExpand, 'Show how to allow')
          : { tabIndex: -1, 'aria-hidden': true })}>
        Show how
      </Menu.Button>
    </div>
  );

  const panelContent = (
    <div className="flex flex-col items-center gap-2 p-4 text-center">
      <Menu.Header className="px-10">{TITLE}</Menu.Header>
      <MicAccessDeniedView />
    </div>
  );

  return (
    <div className="absolute inset-0 z-1 flex items-center justify-center" data-test="mic-access-notice">
      {/* Stays in place to hold the card's spot, hidden while the floating box stands in for it */}
      <div ref={cardRef} className={cn(surface, 'max-w-full', floating && 'invisible')}>
        {card(!floating)}
      </div>
      {floating &&
        createPortal(
          <div className="z-modal-top pointer-events-none fixed inset-0">
            <div ref={measureRef} aria-hidden className="invisible absolute top-0 left-0" style={{ width: panelWidth }}>
              {panelContent}
            </div>
            {cardRect && panelRect && (
              <motion.div
                role="dialog"
                aria-label={TITLE}
                data-test="mic-access-instructions"
                initial={appearInPlace ? { ...panelRect, opacity: 0 } : { ...cardRect, opacity: 1 }}
                animate={{ ...(expanded ? panelRect : cardRect), opacity: 1 }}
                transition={morph}
                onAnimationComplete={() => {
                  if (!expanded) setFloating(false);
                }}
                className={cn(surface, 'pointer-events-auto fixed overflow-hidden')}>
                {/* Each content keeps its final size and stays centred while the box sweeps around it */}
                <motion.div
                  aria-hidden
                  className="absolute top-1/2 left-1/2 -translate-1/2"
                  style={{ width: cardRect.width, height: cardRect.height }}
                  initial={{ opacity: appearInPlace ? 0 : 1 }}
                  animate={{ opacity: expanded ? 0 : 1 }}
                  transition={expanded ? fadeOut : fadeIn}>
                  {card(false)}
                </motion.div>
                <motion.div
                  className="absolute top-1/2 left-1/2 -translate-1/2 overflow-y-auto"
                  style={{ width: panelRect.width, height: panelRect.height }}
                  initial={{ opacity: appearInPlace ? 1 : 0 }}
                  animate={{ opacity: expanded ? 1 : 0 }}
                  transition={expanded ? fadeIn : fadeOut}>
                  {panelContent}
                  <Button
                    size="mini"
                    fullWidth={false}
                    aria-label="Close"
                    data-test="mic-access-instructions-close"
                    className="absolute top-2 right-2"
                    leftIcon={<Icon icon="ic:baseline-close" />}
                    {...registerPanel('mic-access-instructions-close', onCollapse, 'Close', true)}
                  />
                </motion.div>
              </motion.div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
