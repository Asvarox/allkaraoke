import { useIsPresent } from 'motion/react';

import { NavButton } from '~/modules/elements/nav-controls';
import useKeyboardNav, { KeyboardNavContext } from '~/modules/hooks/use-keyboard-nav';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { Stat, StatTiles } from '~/routes/wrapped/elements/cards';
import { Reveal } from '~/routes/wrapped/elements/reveal';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';
import { cn } from '~/utils/cn';

import { formatDuration, plural } from './wording';

/** Lower where the height goes to the tiles */
const BUTTON =
  'max-sm:[@media(max-height:42rem)]:h-12 max-sm:[@media(max-height:42rem)]:min-h-0 max-sm:[@media(max-height:42rem)]:text-sm';

interface Props {
  stats: WrappedStats;
  onReplay: () => void;
  onSing: () => void;
  onExit: () => void;
}

export function Summary({ stats, onReplay, onSing, onExit }: Props) {
  // A slide on its way out must not answer the keyboard anymore
  const enabled = useIsPresent();
  const { register } = useKeyboardNav({
    enabled,
    onBackspace: onExit,
    title: 'Wrapped',
    direction: 'horizontal-vertical',
  });

  const highlights: Stat[] = [
    ['Songs sung', formatter.format(stats.runs)],
    ['Time singing', formatDuration(stats.minutes)],
    ['Points scored', formatter.format(stats.points)],
    ['Singing style', stats.archetype.name],
  ];
  if (stats.artists[0]) highlights.push(['Top artist', stats.artists[0].name]);
  if (stats.topSong) highlights.push(['Most sung song', stats.topSong.song.title]);
  if (stats.best) highlights.push(['Best score', formatter.format(stats.best.score)]);
  if (stats.binge) highlights.push(['Longest session', plural(stats.binge.runs, 'song')]);

  return (
    <KeyboardNavContext value={register}>
      <div className="[container-type:size] flex min-h-0 w-full flex-1 portrait:min-h-45" data-test="wrapped-summary">
        {/* The last row goes where there isn't the height for four */}
        <StatTiles
          stats={highlights}
          after={0}
          className="portrait:grid-cols-2 landscape:grid-cols-4 portrait:[@container(max-height:16rem)]:[&>:nth-child(n+7)]:hidden"
        />
      </div>
      <Reveal after={1} className="grid w-full shrink-0 grid-cols-2 gap-2 px-2 pb-1 sm:grid-cols-3 lg:gap-4">
        <NavButton
          name="wrapped-sing"
          size="regular"
          isDefault
          remoteIcon="play"
          className={cn('max-sm:col-span-2', BUTTON)}
          onClick={onSing}>
          Sing a song
        </NavButton>
        <NavButton name="wrapped-replay" size="regular" className={BUTTON} onClick={onReplay}>
          Watch again
        </NavButton>
        <NavButton name="wrapped-exit" size="regular" className={BUTTON} variant="back" onClick={onExit}>
          Main menu
        </NavButton>
      </Reveal>
    </KeyboardNavContext>
  );
}
