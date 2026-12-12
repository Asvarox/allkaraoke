// oxlint-disable react-refresh/only-export-components
import '~/modules/game-events/event-listeners';
import '~/modules/leaderboard/backfill';
import '~/modules/remote-mic/event-listeners';
import '~/modules/stats/index';
import '~/modules/utils/array-at-polyfill';
import '~/modules/utils/array-find-last-index-polyfill';
import '~/modules/utils/expose-singletons';
import '~/modules/utils/wdyr';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { MotionConfig } from 'motion/react';
import posthog from 'posthog-js';
import { sampleByEvent } from 'posthog-js/lib/src/customizations';
import { PostHogProvider } from 'posthog-js/react';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { v4 } from 'uuid';

import App from '~/app';

import '~/index.css';
import NoPrerender from '~/modules/elements/no-prerender';
import { preloadPitchDetectionVariant } from '~/modules/game-engine/input/mic-strategies/pitch-detection-strategy';
import { fixStoredMergedTrackScores } from '~/modules/songs/stats/merged-track-score-fix';
import {
  type ExceptionListItem,
  hasIgnoredException,
  hasSampledException,
  SAMPLED_EXCEPTION_RATE,
} from '~/modules/utils/ignored-exceptions';
import isE2E from '~/modules/utils/is-e2-e';
import isPreRendering from '~/modules/utils/is-pre-rendering';
import storage from '~/modules/utils/storage';

if (!isE2E() && import.meta.env.VITE_APP_POSTHOG_KEY) {
  posthog.init(import.meta.env.VITE_APP_POSTHOG_KEY, {
    // debug: true,
    api_host: import.meta.env.VITE_APP_POSTHOG_PROXY,
    // CLS isn't attributed by default; its attribution names the element that shifted
    capture_performance: { web_vitals_attribution: ['INP', 'LCP', 'CLS'] },
    ui_host: 'https://eu.posthog.com',
    before_send: [
      (event) => {
        if (event?.event === '$exception') {
          const exceptionList = (event.properties?.['$exception_list'] ?? []) as ExceptionListItem[];
          if (hasIgnoredException(exceptionList)) {
            return null;
          }
          if (hasSampledException(exceptionList)) {
            if (Math.random() >= SAMPLED_EXCEPTION_RATE) return null;
            event.properties = { ...event.properties, $sample_rate: SAMPLED_EXCEPTION_RATE };
          }
        }
        return event;
      },
      // Keep all web vitals events (temporarily, to measure perf fixes) and half of the per-song ping events
      sampleByEvent(['$web_vitals'], 1),
      sampleByEvent(['onlineSongPing', 'remote_mic_song_ping'], 0.5),
    ],
    loaded: (ph) => {
      let storedUser = storage.local.getItem('posthog-user-id');
      if (!storedUser) {
        storedUser = v4();
        storage.local.setItem('posthog-user-id', storedUser);
      }
      ph.identify(storedUser);
    },
  });
  // posthog.featureFlags.override({ websockets_remote_mics: false });
  preloadPitchDetectionVariant();
}

// https://github.com/emotion-js/emotion/issues/2404
const emotionCache = createCache({
  key: 'ec',
  speedy: !isPreRendering,
});

const container = document.getElementById('root');

const root = createRoot(container!);

fixStoredMergedTrackScores();

const LazyToastContainer = lazy(() =>
  import('react-toastify').then(({ ToastContainer }) => ({ default: ToastContainer })),
);

root.render(
  <StrictMode>
    <PostHogProvider client={posthog}>
      <MotionConfig
        transition={isE2E() ? { duration: 0.001 } : undefined}
        reducedMotion={isE2E() ? 'always' : undefined}>
        <CacheProvider value={emotionCache}>
          <App />
          <NoPrerender>
            <Suspense>
              <LazyToastContainer position="bottom-left" theme={'colored'} limit={3} />
            </Suspense>
          </NoPrerender>
        </CacheProvider>
      </MotionConfig>
    </PostHogProvider>
  </StrictMode>,
);
