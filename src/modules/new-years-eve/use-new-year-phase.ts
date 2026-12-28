import { useEffect, useState } from 'react';

import { NewYearPreviewSetting, getNewYearNow } from '~/modules/new-years-eve/new-year-clock';
import getNewYearPhase from '~/modules/new-years-eve/new-year-phase';
import { useSettingValue } from '~/routes/settings/settings-state';

const IDLE_CHECK_INTERVAL = 10_000;

/** Ticks on every full second of the New Year's night, and only checks now and then whether it started otherwise */
export default function useNewYearPhase(enabled: boolean) {
  const [previewOffset] = useSettingValue(NewYearPreviewSetting);
  const [phase, setPhase] = useState(() => getNewYearPhase(getNewYearNow()));

  useEffect(() => {
    if (!enabled) return;

    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = getNewYearNow();
      const currentPhase = getNewYearPhase(now);
      setPhase(currentPhase);
      timeout = setTimeout(tick, currentPhase ? 1000 - (now.getTime() % 1000) : IDLE_CHECK_INTERVAL);
    };
    tick();

    return () => clearTimeout(timeout);
  }, [enabled, previewOffset]);

  return enabled ? phase : null;
}
