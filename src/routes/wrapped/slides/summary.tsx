import { useIsPresent } from 'motion/react';

import { NavButton } from '~/modules/elements/nav-controls';
import useKeyboardNav, { KeyboardNavContext } from '~/modules/hooks/use-keyboard-nav';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { Stat, StatTiles } from '~/routes/wrapped/elements/cards';
import { Reveal } from '~/routes/wrapped/elements/reveal';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';

import { formatDuration, plural } from './wording';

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
      <div className="flex min-h-0 w-full flex-1" data-test="wrapped-summary">
        <StatTiles stats={highlights} after={0} className="portrait:grid-cols-2 landscape:grid-cols-4" />
      </div>
      <Reveal after={1} className="grid w-full shrink-0 grid-cols-2 gap-2 px-2 pb-1 sm:grid-cols-3 lg:gap-4">
        <NavButton
          name="wrapped-sing"
          size="regular"
          isDefault
          remoteIcon="play"
          className="max-sm:col-span-2"
          onClick={onSing}>
          Sing a song
        </NavButton>
        <NavButton name="wrapped-replay" size="regular" onClick={onReplay}>
          Watch again
        </NavButton>
        <NavButton name="wrapped-exit" size="regular" variant="back" onClick={onExit}>
          Main menu
        </NavButton>
      </Reveal>
    </KeyboardNavContext>
  );
}
