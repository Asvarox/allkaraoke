import posthog from 'posthog-js';

import { FeatureFlags } from '~/modules/utils/feature-flags';
import isDev from '~/modules/utils/is-dev';

const FLAGS_TIMEOUT_MS = 2000;

const externalCatalogUrl: string | undefined = import.meta.env.VITE_APP_SONGS_URL;

const devToken: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_APP_SONGS_TOKEN : undefined;

const isExternalCatalogEnabled = () => {
  if (isDev()) return Promise.resolve(true);
  if (!posthog.__loaded) return Promise.resolve(false);

  const cached = posthog.isFeatureEnabled(FeatureFlags.ExternalSongCatalog);
  if (cached !== undefined) return Promise.resolve(cached);

  return new Promise<boolean>((resolve) => {
    const timeout = setTimeout(() => resolve(false), FLAGS_TIMEOUT_MS);
    const unsubscribe = posthog.onFeatureFlags(() => {
      clearTimeout(timeout);
      // PostHog runs this synchronously when the flags are already loaded, before `unsubscribe` is set
      queueMicrotask(() => unsubscribe());
      resolve(posthog.isFeatureEnabled(FeatureFlags.ExternalSongCatalog) === true);
    });
  });
};

// Decided once per page load, so a flag change can't mix songs from both catalogs in one session
let catalogUrl: Promise<string> | undefined;

export const getSongCatalogUrl = () =>
  (catalogUrl ??= externalCatalogUrl
    ? isExternalCatalogEnabled().then((enabled) => (enabled ? externalCatalogUrl : ''))
    : Promise.resolve(''));

export const fetchFromSongCatalog = async (path: string) => {
  const url = `${await getSongCatalogUrl()}${path}`;

  return devToken ? fetch(url, { headers: { Authorization: `Bearer ${devToken}` } }) : fetch(url);
};
