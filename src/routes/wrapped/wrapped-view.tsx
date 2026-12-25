import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import Logo from '~/modules/elements/logo';
import PageFrame from '~/modules/elements/page-frame';
import useKeyboard from '~/modules/hooks/use-keyboard';
import useKeyboardHelp from '~/modules/hooks/use-keyboard-help';
import { menuNavigate } from '~/modules/sound-manager';
import { HelpEntry } from '~/routes/keyboard-help/context';
import MenuFooter from '~/routes/welcome/menu-footer';

import { StillContext } from './elements/still-context';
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

/** Wrapped in the main menu's frame: one panel whose content changes, under its title and the playback controls */
export function WrappedView({ stats, catalogue, still, initialSlide = 0, onFinish, onReplay, onSing, onExit }: Props) {
  const [index, setIndex] = useState(initialSlide);
  const [paused, setPaused] = useState(false);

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
    isPlaying,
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

  return (
    <PageFrame fixedFrom="lg">
      {/* Reserves the corner the app's toolbar is fixed to, as the main menu does */}
      <header className="phone:landscape:hidden flex shrink-0 items-center pr-32">
        <div className="text-[min(13vw,5.25rem)]">
          <Logo />
        </div>
      </header>

      <div className="phone:landscape:pr-44 flex shrink-0 items-center justify-between gap-4 max-sm:min-h-15">
        <div className="flex min-w-0 items-center gap-2">
          {/* Pointer only: the keyboard has Backspace, and the phone its own control */}
          <button
            type="button"
            onClick={onExit}
            aria-label="Back to the main menu"
            className="text-active flex shrink-0 cursor-pointer items-center">
            <Icon icon="ic:baseline-arrow-back" className="drop-shadow-legible text-2xl" />
          </button>
          <Typography as="h1" active className="text-shadow-legible text-xl leading-tight font-bold max-sm:text-lg">
            {title}
          </Typography>
        </div>
        <div className="flex shrink-0 gap-2">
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

      <Box
        className="min-h-0 flex-1 items-stretch justify-start gap-4 border border-white/10 p-4 lg:p-6"
        data-test="wrapped-page"
        data-slide={id}>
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
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-1"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={still ? undefined : { opacity: 0 }}
            transition={{ duration: still ? 0 : 0.15 }}>
            <div className="m-auto flex w-full max-w-6xl flex-col items-center gap-4 lg:gap-6">
              <StillContext value={still}>
                {slide?.content ?? <Summary stats={stats} onReplay={replay} onSing={onSing} onExit={onExit} />}
              </StillContext>
            </div>
          </motion.section>
        </AnimatePresence>
      </Box>

      <MenuFooter />
    </PageFrame>
  );
}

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
    <div aria-hidden className="flex shrink-0 gap-1">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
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
