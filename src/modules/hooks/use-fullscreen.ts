import { useEffect } from 'react';

import isE2E from '~/modules/utils/is-e2-e';
import { whenViewTransitionFinished } from '~/modules/utils/start-view-transition';
import { AutoEnableFullscreenSetting, useSettingValue } from '~/routes/settings/settings-state';

export default function useFullscreen() {
  const [autoEnableFullscreen] = useSettingValue(AutoEnableFullscreenSetting);

  useEffect(() => {
    if (!autoEnableFullscreen || isE2E()) return;
    let cancelled = false;
    // Entering fullscreen resizes the viewport and re-lays out the page, so it waits for the
    // navigation's view transition rather than landing in the middle of it
    whenViewTransitionFinished().then(() => {
      if (cancelled || document.fullscreenElement) return;
      try {
        document.body.requestFullscreen().catch(console.info);
      } catch (_e) {}
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- auto-enable is intentionally a mount-only action
  }, []);
}
