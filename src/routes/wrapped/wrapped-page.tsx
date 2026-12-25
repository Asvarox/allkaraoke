import { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Redirect } from 'wouter';

import { useBackground } from '~/modules/elements/background-context';
import PageLoader from '~/modules/elements/page-loader';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import isE2E from '~/modules/utils/is-e2-e';
import startViewTransition from '~/modules/utils/start-view-transition';
import LayoutGame from '~/routes/layout-game';
import { WrappedPromptYearSetting } from '~/routes/settings/settings-state';

import { StillContext } from './elements/still-context';
import { catalogueFacts } from './game-facts';
import { useWrapped } from './use-wrapped';
import useWrappedEnabled from './use-wrapped-enabled';
import { trackWrappedFinished, trackWrappedStarted } from './wrapped-analytics';
import { WrappedFailed, WrappedLocked, WrappedStart } from './wrapped-menus';
import { WRAPPED_YEAR } from './wrapped-season';
import { WrappedView } from './wrapped-view';

function WrappedPage() {
  const isEnabled = useWrappedEnabled();

  if (isEnabled === undefined) return <PageLoader />;
  return isEnabled ? <Wrapped /> : <Redirect to="menu/" replace />;
}

function Wrapped() {
  const { stats, runs, loading, error, retry } = useWrapped();
  const [started, setStarted] = useState(false);
  const still = usePrefersReducedMotion() || isE2E();
  const navigate = useSmoothNavigate();
  const exit = () => navigate('menu/');
  const sing = () => navigate('game/');
  const start = () => {
    // Found it on their own, so there's nothing left to tell them about
    WrappedPromptYearSetting.set(WRAPPED_YEAR);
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
      {!loading && error && <WrappedFailed onRetry={retry} onExit={exit} />}
      {!loading && !error && !stats && <WrappedLocked runs={runs} onSing={sing} onExit={exit} />}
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
