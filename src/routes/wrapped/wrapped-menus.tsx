import { Menu } from '~/modules/elements/akui/menu';
import MenuWithLogo from '~/modules/elements/menu-with-logo';
import { NavButton } from '~/modules/elements/nav-controls';
import useKeyboardNav, { KeyboardNavContext } from '~/modules/hooks/use-keyboard-nav';
import { cn } from '~/utils/cn';

import { NoteLane } from './elements/note-lane';
import useKeyHelpShown from './elements/use-key-help-shown';
import { isWrappedYear, MIN_RUNS, WRAPPED_YEAR } from './wrapped-season';

/** The way in. Also gives the browser the click it wants before it lets music play */
export function WrappedStart({ onStart, onExit }: { onStart: () => void; onExit: () => void }) {
  const { register } = useKeyboardNav({ onBackspace: onExit, title: 'Wrapped' });
  const isHelpShown = useKeyHelpShown();

  return (
    <>
      <div
        className={cn(
          'phone:landscape:hidden pointer-events-none fixed inset-x-0 bottom-0 flex flex-col gap-6 overflow-clip p-3 pt-24 lg:px-6',
          isHelpShown && 'lg:pl-[32.5rem]',
        )}>
        <NoteLane player={0} line={0} seconds={12} className="h-[12dvh] landscape:hidden" />
        <NoteLane player={1} line={0} seconds={12} className="h-[12dvh]" />
      </div>
      <MenuWithLogo>
        <KeyboardNavContext value={register}>
          <Menu.Header>Wrapped {WRAPPED_YEAR}</Menu.Header>
          <Menu.HelpText>
            See what you sang in {WRAPPED_YEAR}: your top songs and artists, best scores and longest sessions.
          </Menu.HelpText>
          <NavButton name="wrapped-start" isDefault remoteIcon="play" onClick={onStart}>
            Start
          </NavButton>
          <NavButton name="wrapped-exit" variant="back" onClick={onExit}>
            Back to main menu
          </NavButton>
        </KeyboardNavContext>
      </MenuWithLogo>
    </>
  );
}

interface LockedProps {
  /** Songs sung so far, fewer than it takes */
  runs: number;
  onSing: () => void;
  onExit: () => void;
}

export function WrappedLocked({ runs, onSing, onExit }: LockedProps) {
  const { register } = useKeyboardNav({ onBackspace: onExit, title: 'Wrapped' });
  const missing = MIN_RUNS - runs;
  const canStillSing = isWrappedYear(new Date().toISOString());

  return (
    <MenuWithLogo>
      <KeyboardNavContext value={register}>
        <Menu.Header>Wrapped {WRAPPED_YEAR}</Menu.Header>
        <Menu.HelpText data-test="wrapped-locked">
          You need at least {MIN_RUNS} songs sung in {WRAPPED_YEAR} to see your stats.{' '}
          {canStillSing ? (
            <>
              Sing{' '}
              <strong>
                {missing} more {missing === 1 ? 'song' : 'songs'}
              </strong>{' '}
              before the year ends.
            </>
          ) : (
            <>
              You sang <strong>{runs}</strong>.
            </>
          )}
        </Menu.HelpText>
        <NavButton name="wrapped-sing" isDefault remoteIcon="play" onClick={onSing}>
          Sing a song
        </NavButton>
        <NavButton name="wrapped-exit" variant="back" onClick={onExit}>
          Back to main menu
        </NavButton>
      </KeyboardNavContext>
    </MenuWithLogo>
  );
}

/** The history couldn't be read, which isn't the same as there being too little of it */
export function WrappedFailed({ onRetry, onExit }: { onRetry: () => void; onExit: () => void }) {
  const { register } = useKeyboardNav({ onBackspace: onExit, title: 'Wrapped' });

  return (
    <MenuWithLogo>
      <KeyboardNavContext value={register}>
        <Menu.Header>Wrapped {WRAPPED_YEAR}</Menu.Header>
        <Menu.HelpText data-test="wrapped-failed">Failed to load your stats.</Menu.HelpText>
        <NavButton name="wrapped-retry" isDefault onClick={onRetry}>
          Try again
        </NavButton>
        <NavButton name="wrapped-exit" variant="back" onClick={onExit}>
          Back to main menu
        </NavButton>
      </KeyboardNavContext>
    </MenuWithLogo>
  );
}
