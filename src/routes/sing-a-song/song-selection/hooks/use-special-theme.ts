import { useEffect } from 'react';
import { ValuesType } from 'utility-types';

import { SongPreview } from '~/interfaces';
import { useBackground } from '~/modules/elements/background-context';
import { backgroundTheme } from '~/modules/elements/layout-with-background';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';
import { BackgroundThemeSetting, useSettingValue } from '~/routes/settings/settings-state';

const useSpecialSongTheme = (
  songPreview: SongPreview,
  theme: backgroundTheme,
  checkFn: (song: SongPreview) => boolean,
) => {
  const [backgroundTheme, setBackgroundTheme] = useSettingValue(BackgroundThemeSetting);
  const isSpecialThemeSong = checkFn(songPreview);
  useBackground(true, isSpecialThemeSong ? theme : 'regular');

  useEffect(() => {
    if (isSpecialThemeSong) {
      setBackgroundTheme(theme);
    } else if (backgroundTheme === theme) {
      // Background is set to this special theme but the song is no longer special — reset to regular
      setBackgroundTheme('regular');
    }
  }, [isSpecialThemeSong, theme, backgroundTheme, setBackgroundTheme]);

  return isSpecialThemeSong;
};

export const useSpecialTheme = (
  songPreview: SongPreview,
  feature: ValuesType<typeof FeatureFlags>,
  check: (preview: SongPreview) => boolean,
  theme: backgroundTheme,
  enabledWhileLoading = false,
) => {
  const isSpecialThemeEnabled = useFeatureFlag(feature, enabledWhileLoading);
  // Only the check is gated, so a theme left over from before the flag was turned off still gets reset
  useSpecialSongTheme(songPreview, theme, isSpecialThemeEnabled ? check : () => false);
};
