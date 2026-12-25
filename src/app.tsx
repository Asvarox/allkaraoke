import { Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { PostHogErrorBoundary } from 'posthog-js/react';
import { Suspense, ViewTransition, lazy, useMemo, useState } from 'react';
import { AroundNavHandler, Route, Router, Switch } from 'wouter';

import { ErrorFallback } from '~/modules/elements/error-fallback';
import LayoutWithBackgroundProvider from '~/modules/elements/layout-with-background';
import PageLoader from '~/modules/elements/page-loader';
import { useTransitionLocation, useTransitionSearch } from '~/modules/hooks/use-transition-location';
import { PAGE_TRANSITION, trackViewTransition } from '~/modules/utils/start-view-transition';
import ExcludeLanguages from '~/routes/exclude-languages/exclude-languages';
import Game from '~/routes/game/game';
import { KeyboardHelpProvider } from '~/routes/keyboard-help/context';
import LandingPage from '~/routes/landing-page/landing-page';
import ManageSongs from '~/routes/manage-songs/manage-songs';
import QuickSetup from '~/routes/quick-setup/quick-setup';
import RemoteMic from '~/routes/remote-mic/remote-mic';
import routePaths from '~/routes/route-paths';
import { CalibrationSettings } from '~/routes/settings/calibration';
import RemoteMicSettings from '~/routes/settings/remote-mic-settings';
import Settings from '~/routes/settings/settings';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';
import SocialMediaElements from '~/routes/social-media-elements/social-media-elements';
import Welcome from '~/routes/welcome/welcome';

import Convert from './routes/convert/convert';
import Edit from './routes/edit/edit';
import SelectInput from './routes/select-input/select-input';

const LazySongList = lazy(() =>
  import('~/routes/manage-songs/song-management').then((modules) => ({ default: modules.SongList })),
);
const LazyAdmin = lazy(() => import('~/routes/admin/admin'));
const LazyOnline = lazy(() => import('~/routes/online/online'));
const LazyHistory = lazy(() => import('~/routes/history/history-page'));
const LazyWrapped = lazy(() => import('~/routes/wrapped/wrapped-page'));
const LazySetlist = lazy(() => import('~/routes/edit/setlists').then((modules) => ({ default: modules.default })));
// import.meta.env.DEV is statically replaced at build time, so this whole branch (and the dev-screenshots
// module's eager glob import of the test screenshot PNGs) is dead-code-eliminated from production builds.
const LazyDevScreenshots = import.meta.env.DEV ? lazy(() => import('~/routes/dev-screenshots/dev-screenshots')) : null;
const LazyDevMergeTracks = import.meta.env.DEV
  ? lazy(() => import('~/routes/dev-merge-tracks/dev-merge-tracks'))
  : null;

// The app navigates with base-relative paths (`menu/`). wouter v3 treats a `/` base as empty and joins it
// with the target as-is, which would turn them into document-relative URLs (`/edit/song/menu/`), so anchor
// them at the root the way wouter v2 did
const toAbsolutePath = (path: string) => (path.startsWith('/') ? path : `/${path}`);
const aroundNav: AroundNavHandler = (navigate, to, options) => navigate(toAbsolutePath(to), options);

// Commenting this out as there are many failed to fetch errors coming from Googlebot
// // This is a hack to preload the game scene so that it's ready when the user clicks on the game button
// // without increasing initial load time. Vite doesn't support prefetch yet
// // https://github.com/vitejs/vite/issues/10600
// const prefetchGame = import('./routes/game/game');
// const LazyGame = lazy(() => prefetchGame);

function App() {
  const [graphicSetting] = useSettingValue(GraphicSetting);
  // Remounts the boundary (and everything below it) when "Reset Error" is clicked, since
  // PostHogErrorBoundary has no reset method of its own.
  const [errorBoundaryKey, setErrorBoundaryKey] = useState(0);

  const theme = useMemo<Theme>(
    () =>
      createTheme({
        graphicSetting,
      }),
    [graphicSetting],
  );

  return (
    <ThemeProvider theme={theme}>
      <PostHogErrorBoundary
        key={errorBoundaryKey}
        fallback={(props) => <ErrorFallback {...props} resetError={() => setErrorBoundaryKey((key) => key + 1)} />}>
        <LayoutWithBackgroundProvider>
          <KeyboardHelpProvider>
            <Router
              base={import.meta.env.BASE_URL}
              hrefs={toAbsolutePath}
              aroundNav={aroundNav}
              hook={useTransitionLocation}
              searchHook={useTransitionSearch}>
              {/* Cross-fades the page on `startViewTransition` calls; other transitions (filtering, deferred renders) don't animate */}
              <ViewTransition
                default="none"
                update={{ default: 'none', [PAGE_TRANSITION]: 'auto' }}
                onUpdate={trackViewTransition}>
                <Switch>
                  <Route path={routePaths.QUICK_SETUP} component={QuickSetup} />
                  <Route path={routePaths.MENU} component={Welcome} />
                  <Route path={routePaths.EXCLUDE_LANGUAGES} component={ExcludeLanguages} />
                  <Route
                    path={routePaths.HISTORY}
                    component={() => (
                      <Suspense fallback={<PageLoader />}>
                        <LazyHistory />
                      </Suspense>
                    )}
                  />
                  <Route path={routePaths.WRAPPED}>
                    <Suspense fallback={<PageLoader />}>
                      <LazyWrapped />
                    </Suspense>
                  </Route>
                  <Route path={routePaths.GAME}>
                    {/*<Suspense fallback={<PageLoader />}><LazyGame /></Suspense>*/}
                    <Game />
                  </Route>
                  {/* One entry for the room and the host's song browser (`online/pick-song`): a second
                    <Route> would remount `Online` on the way in and drop the room connection */}
                  <Route path={`${routePaths.ONLINE}/:section?`}>
                    <Suspense fallback={<PageLoader />}>
                      <LazyOnline />
                    </Suspense>
                  </Route>
                  <Route path={routePaths.SELECT_INPUT} component={SelectInput} />
                  <Route path={routePaths.SETTINGS} component={Settings} />
                  <Route path={routePaths.SETTINGS_REMOTE_MICS} component={RemoteMicSettings} />
                  <Route path={routePaths.SETTINGS_CALIBRATION} component={CalibrationSettings} />
                  <Route path={routePaths.REMOTE_MIC} component={RemoteMic} />
                  <Route path={routePaths.MANAGE_SONGS} component={ManageSongs} />
                  <Route
                    path={routePaths.ADMIN}
                    component={() => (
                      <Suspense fallback={<PageLoader />}>
                        <LazyAdmin />
                      </Suspense>
                    )}
                  />
                  <Route path="social-media-elements" component={SocialMediaElements} />
                  {LazyDevScreenshots && (
                    <Route
                      path="dev/screenshots"
                      component={() => (
                        <Suspense fallback={<PageLoader />}>
                          <LazyDevScreenshots />
                        </Suspense>
                      )}
                    />
                  )}
                  {LazyDevMergeTracks && (
                    <Route
                      path="dev/merge-tracks"
                      component={() => (
                        <Suspense fallback={<PageLoader />}>
                          <LazyDevMergeTracks />
                        </Suspense>
                      )}
                    />
                  )}
                  <Route path={routePaths.CONVERT} component={() => <Convert />} />
                  <Route
                    path={routePaths.EDIT_SONGS_LIST}
                    component={() => (
                      <Suspense fallback={<PageLoader />}>
                        <LazySongList />
                      </Suspense>
                    )}
                  />
                  <Route path={routePaths.EDIT_SONG}>
                    <Edit />
                  </Route>
                  <Route
                    path={routePaths.EDIT_SETLISTS}
                    component={() => (
                      <Suspense fallback={<PageLoader />}>
                        <LazySetlist />
                      </Suspense>
                    )}
                  />
                  <Route path={routePaths.INDEX} component={LandingPage} />
                </Switch>
              </ViewTransition>
            </Router>
          </KeyboardHelpProvider>
        </LayoutWithBackgroundProvider>
      </PostHogErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
