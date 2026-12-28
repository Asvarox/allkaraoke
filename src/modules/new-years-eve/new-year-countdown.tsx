import { CSSProperties } from 'react';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import { goldFillBase } from '~/modules/game-engine/drawing/styles';
import { NewYearPhase, formatTimeLeft } from '~/modules/new-years-eve/new-year-phase';
import { cn } from '~/utils/cn';

const FINAL_COUNTDOWN = 10_000;
const CHEER_DURATION = 60_000;

// Its own transition name keeps it in place while the screens underneath crossfade
const countdownStyle: CSSProperties & { viewTransitionName?: string } = { viewTransitionName: 'new-year-countdown' };

interface Props {
  phase: NewYearPhase;
  isSinging: boolean;
  /** Leaves just the icon, which brings the rest back */
  isHidden: boolean;
  onToggle: () => void;
}

export default function NewYearCountdown({ phase, isSinging, isHidden, onToggle }: Props) {
  const isFinalCountdown = !isHidden && phase.type === 'countdown' && phase.msLeft <= FINAL_COUNTDOWN;
  const isCheering = !isHidden && phase.type === 'celebration' && phase.msSince < CHEER_DURATION;

  return (
    <div
      style={countdownStyle}
      className={cn(
        'z-toolbar pointer-events-none fixed right-2 origin-top-right transition-[scale,top] duration-500',
        // Below the toolbar, and in the song selection also below the row of letters
        isSinging ? 'top-16 max-md:top-14' : 'top-30 max-md:top-28',
        (isFinalCountdown || isCheering) && 'scale-150',
      )}>
      <Button
        size="mini"
        type="button"
        data-test="new-year-countdown"
        aria-label={isHidden ? 'Show the New Year countdown' : undefined}
        aria-expanded={!isHidden}
        title={isHidden ? 'Show' : 'Hide'}
        // Short enough to end where the live scoreboard starts
        className={cn(
          'h-8 min-w-0 rounded-full bg-black/75! leading-none normal-case max-md:text-sm',
          isHidden && 'w-8 px-0',
        )}
        // A click mustn't take the focus, or the next Enter meant for the game would land here
        onMouseDown={(event) => event.preventDefault()}
        onClick={onToggle}>
        <Icon
          icon="mdi:party-popper"
          width="1.2em"
          height="1.2em"
          className={cn(
            'shrink-0',
            isCheering && 'animate-[newYearPopper_1.2s_ease-in-out_infinite] motion-reduce:animate-none',
          )}
          style={{ color: goldFillBase.toHexString() }}
        />
        {isHidden ? null : phase.type === 'countdown' ? (
          <span role="timer">
            {!isFinalCountdown && 'New Year in '}
            <span
              // Remounts every second of the final countdown, which replays the pop
              key={isFinalCountdown ? Math.ceil(phase.msLeft / 1000) : 'time-left'}
              data-test="new-year-time-left"
              className={cn(
                'text-active inline-block tabular-nums',
                isFinalCountdown &&
                  'min-w-[2ch] animate-[newYearTick_1s_ease-out] text-center motion-reduce:animate-none',
              )}>
              {formatTimeLeft(phase.msLeft)}
            </span>
          </span>
        ) : (
          <span className="text-active">Happy New Year {phase.year}!</span>
        )}
      </Button>
    </div>
  );
}
