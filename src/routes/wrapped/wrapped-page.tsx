import { useState } from 'react';
import { Helmet } from 'react-helmet';

import { useBackground } from '~/modules/elements/background-context';
import PageLoader from '~/modules/elements/page-loader';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import isE2E from '~/modules/utils/is-e2-e';
import startViewTransition from '~/modules/utils/start-view-transition';
import LayoutGame from '~/routes/layout-game';

import { StillContext } from './elements/still-context';
import { catalogueFacts } from './game-facts';
import { useWrapped } from './use-wrapped';
import { trackWrappedFinished, trackWrappedStarted } from './wrapped-analytics';
import { WrappedLocked, WrappedStart } from './wrapped-menus';
import { WRAPPED_YEAR } from './wrapped-season';
import { WrappedView } from './wrapped-view';

function WrappedPage() {
  const { stats, runs, loading } = useWrapped();
  const [started, setStarted] = useState(false);
  const still = usePrefersReducedMotion() || isE2E();
  const navigate = useSmoothNavigate();
  const exit = () => navigate('menu/');
  const sing = () => navigate('game/');
  const start = () => {
    trackWrappedStarted(runs);
    startViewTransition(() => setStarted(true));
  };

  useBackground(true);
  useBackgroundMusic(started);

  return (
    <>
      <Helmet>
        <title>{`Wrapped ${WRAPPED_YEAR} | AllKaraoke.Party`}</title>
      </Helmet>
      {loading && <PageLoader />}
      {!loading && !stats && <WrappedLocked runs={runs} onSing={sing} onExit={exit} />}
      {stats && !started && (
        <StillContext value={still}>
          <WrappedStart onStart={start} onExit={exit} />
        </StillContext>
      )}
      {stats && started && (
        <LayoutGame>
          <WrappedView
            stats={stats}
            catalogue={catalogueFacts}
            still={still}
            onFinish={trackWrappedFinished}
            onReplay={() => trackWrappedStarted(runs, { rewatch: true })}
            onSing={sing}
            onExit={exit}
          />
        </LayoutGame>
      )}
    </>
  );
}

export default WrappedPage;
