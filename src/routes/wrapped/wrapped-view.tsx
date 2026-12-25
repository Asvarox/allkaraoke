import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import Typography from '~/modules/elements/akui/primitives/typography';
import Logo from '~/modules/elements/logo';
import useKeyboard from '~/modules/hooks/use-keyboard';
import useKeyboardHelp from '~/modules/hooks/use-keyboard-help';
import { useIsKeyboardClaimed } from '~/modules/hooks/use-keyboard-nav';
import { menuNavigate } from '~/modules/sound-manager';
import { HelpEntry } from '~/routes/keyboard-help/context';
import { BackgroundMusicCredit } from '~/routes/welcome/menu-footer';
import { cn } from '~/utils/cn';

import { fluidText } from './elements/fluid-text';
import { NoteLane } from './elements/note-lane';
import { StillContext } from './elements/still-context';
import useKeyHelpShown from './elements/use-key-help-shown';
import { CatalogueFacts } from './game-facts';
import { buildSlides } from './slides/build-slides';
import { Summary } from './slides/summary';
import { WrappedStats } from './stats/compute-wrapped';
import { WRAPPED_YEAR } from './wrapped-season';

interface Props {
  stats: WrappedStats;
  catalogue: CatalogueFacts;
  /** Everything in its final place and no moving on by itself, for reduced motion and screenshots */
  still: boolean;
  initialSlide?: number;
  /** The summary showed, the last slide */
  onFinish?: () => void;
  onReplay?: () => void;
  onSing: () => void;
  onExit: () => void;
}

/** One slide at a time, over the whole screen, between two players singing along the edges */
export function WrappedView({ stats, catalogue, still, initialSlide = 0, onFinish, onReplay, onSing, onExit }: Props) {
  const [index, setIndex] = useState(initialSlide);
  const [paused, setPaused] = useState(false);
  const isHelpShown = useKeyHelpShown();
  const isKeyboardClaimed = useIsKeyboardClaimed();

  const slides = buildSlides(stats, catalogue);
  const summaryIndex = slides.length;
  const slide = slides[index];
  const id = slide?.id ?? 'summary';
  const title = slide?.title ?? `Your ${WRAPPED_YEAR} summary`;
  const isPlaying = index < summaryIndex;
  const canPause = isPlaying && !still;

  const goTo = (target: number) => {
    if (target < 0 || target > summaryIndex) return;
    setIndex(target);
    setPaused(false);
    if (target === summaryIndex) onFinish?.();
  };
  const step = (by: 1 | -1) => {
    menuNavigate.play();
    goTo(index + by);
  };
  const replay = () => {
    onReplay?.();
    goTo(0);
  };
  const togglePause = () => setPaused((current) => !current);

  useKeyboard(
    {
      left: () => step(-1),
      right: () => step(1),
      accept: canPause ? togglePause : undefined,
      back: onExit,
    },
    // The summary has buttons to answer the keyboard instead
    isPlaying && !isKeyboardClaimed,
    [index, canPause, summaryIndex],
  );
  useKeyboardHelp(
    // Memoized for its identity: `useKeyboardHelp` publishes the entry whenever it changes
    useMemo<HelpEntry>(
      () => ({
        mode: 'classic',
        title: 'Wrapped',
        horizontal: 'Previous / next',
        accept: canPause ? (paused ? 'Play' : 'Pause') : undefined,
        back: 'Main menu',
      }),
      [canPause, paused],
    ),
    isPlaying,
  );

  const lane = { line: index, seconds: slide?.seconds ?? 3, paused };

  return (
    <StillContext value={still}>
      {/* Clipped rather than hidden, which could still be scrolled to where the glow of the notes ends */}
      <div
        className="flex h-dvh w-screen flex-col gap-2 overflow-clip p-3 lg:gap-3 lg:px-6 lg:pt-4"
        data-test="wrapped-page"
        data-slide={id}>
        {/* Leaves out the corner the app's toolbar is fixed to */}
        <header className={cn('phone:landscape:hidden flex shrink-0 items-center pr-36 lg:pr-52', EDGE_HEIGHT)}>
          {isPlaying ? (
            <NoteLane player={0} {...lane} className="h-full flex-1" />
          ) : (
            <div className="text-[length:min(9dvh,(100vw-10.5rem)/4.5,6rem)]">
              <Logo />
            </div>
          )}
        </header>

        {/* Over the notes, whose glow spreads past their lane */}
        <div className="phone:landscape:pr-36 relative z-1 flex shrink-0 items-center gap-2 lg:gap-4">
          {/* Pointer only: the keyboard has Backspace, and the phone its own control */}
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to the main menu"
            className={cn('text-active flex shrink-0 cursor-pointer items-center', fluidText.title)}>
            <Icon icon="ic:baseline-arrow-back" className="drop-shadow-legible" />
          </button>
          <Typography
            as="h1"
            active
            className={cn('text-shadow-legible min-w-0 leading-tight font-bold', fluidText.title)}>
            {title}
          </Typography>
        </div>

        <Progress
          count={summaryIndex}
          current={index}
          seconds={slide && !still ? slide.seconds : null}
          paused={paused}
          onDone={() => goTo(index + 1)}
        />

        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={id}
            aria-label={title}
            className="relative z-1 flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto lg:gap-4"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={still ? undefined : { opacity: 0 }}
            transition={{ duration: still ? 0 : 0.15 }}>
            {slide?.content ?? <Summary stats={stats} onReplay={replay} onSing={onSing} onExit={onExit} />}
          </motion.section>
        </AnimatePresence>

        <footer className="flex shrink-0 flex-col gap-1">
          {/* The other corner belongs to the keyboard help, where it shows */}
          <div className={cn('flex items-center gap-4', EDGE_HEIGHT, isHelpShown && 'lg:pl-[31rem]')}>
            <NoteLane player={1} {...lane} className="h-full flex-1" />
            <div className="relative z-1 flex shrink-0 gap-2">
              <Button
                size="mini"
                aria-label="Previous"
                disabled={index === 0}
                leftIcon={<Icon icon="ic:baseline-keyboard-arrow-left" />}
                onClick={() => step(-1)}
                data-test="wrapped-previous"
              />
              {!still && (
                <Button
                  size="mini"
                  aria-label={paused ? 'Play' : 'Pause'}
                  disabled={!canPause}
                  leftIcon={<Icon icon={paused ? 'ic:baseline-play-arrow' : 'ic:baseline-pause'} />}
                  onClick={togglePause}
                  data-test="wrapped-pause"
                />
              )}
              <Button
                size="mini"
                aria-label="Next"
                disabled={!isPlaying}
                leftIcon={<Icon icon="ic:baseline-keyboard-arrow-right" />}
                onClick={() => step(1)}
                data-test="wrapped-next"
              />
            </div>
          </div>
          <BackgroundMusicCredit className="relative z-1 text-right max-sm:text-center" />
        </footer>
      </div>
    </StillContext>
  );
}

/** Of the strips of notes along the top and the bottom of the screen. Lower on a phone whose browser takes its share */
const EDGE_HEIGHT = 'h-[clamp(2.75rem,12dvh,9rem)] max-sm:h-16 max-sm:[@media(max-height:42rem)]:h-12';

interface ProgressProps {
  count: number;
  current: number;
  /** How long the current slide stays, `null` when it waits for the viewer */
  seconds: number | null;
  paused: boolean;
  onDone: () => void;
}

/** One bar per slide. The current one's animation is also the clock that moves the slides on, so pausing it is enough */
function Progress({ count, current, seconds, paused, onDone }: ProgressProps) {
  return (
    <div aria-hidden className="relative z-1 flex shrink-0 gap-1 lg:gap-2">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className="h-[clamp(0.375rem,1vmin,0.75rem)] flex-1 overflow-hidden rounded-full bg-black/40">
          {index <= current && (
            <span
              className="bg-active block h-full origin-left rounded-full"
              style={
                index === current && seconds !== null
                  ? {
                      animation: `wrapped-progress ${seconds}s linear`,
                      animationPlayState: paused ? 'paused' : 'running',
                    }
                  : undefined
              }
              onAnimationEnd={index === current ? onDone : undefined}
            />
          )}
        </span>
      ))}
    </div>
  );
}
