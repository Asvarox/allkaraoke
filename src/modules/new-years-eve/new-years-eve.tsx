import { Suspense, lazy } from 'react';

import Fireworks from '~/modules/new-years-eve/fireworks';
import { NewYearPreviewSetting } from '~/modules/new-years-eve/new-year-clock';
import NewYearCountdown from '~/modules/new-years-eve/new-year-countdown';
import { NewYearHiddenSetting } from '~/modules/new-years-eve/new-year-hidden-setting';
import useNewYearPhase from '~/modules/new-years-eve/use-new-year-phase';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import isE2E from '~/modules/utils/is-e2-e';
import useFeatureFlag from '~/modules/utils/use-feature-flag';
import { useSettingValue } from '~/routes/settings/settings-state';

// import.meta.env.DEV is statically replaced at build time, so the panel never ships to production
const LazyPreviewPanel = import.meta.env.DEV ? lazy(() => import('~/modules/new-years-eve/preview-panel')) : null;

const FIREWORKS_DURATION = 60_000;
// The last shells get this long to burn out before the canvas goes away
const FIREWORKS_FADE_OUT = 6_000;

interface Props {
  isSinging: boolean;
}

/** Rendered once above all the game screens, so moving between them doesn't restart anything */
export default function NewYearsEve({ isSinging }: Props) {
  // Tests and screenshots must look the same on the New Year's night as on any other day
  const isEnabled = useFeatureFlag(FeatureFlags.NewYearsEve) && !isE2E();
  const phase = useNewYearPhase(isEnabled);
  const [previewOffset] = useSettingValue(NewYearPreviewSetting);
  const [isHidden, setIsHidden] = useSettingValue(NewYearHiddenSetting);

  return (
    <>
      {!isHidden && phase?.type === 'celebration' && phase.msSince < FIREWORKS_DURATION && (
        <Fireworks
          // Triggering them again in the preview starts them over
          key={previewOffset}
          launching={phase.msSince < FIREWORKS_DURATION - FIREWORKS_FADE_OUT}
        />
      )}
      {phase && (
        <NewYearCountdown
          phase={phase}
          isSinging={isSinging}
          isHidden={isHidden}
          onToggle={() => setIsHidden(!isHidden)}
        />
      )}
      {LazyPreviewPanel && isEnabled && (
        <Suspense>
          <LazyPreviewPanel />
        </Suspense>
      )}
    </>
  );
}
