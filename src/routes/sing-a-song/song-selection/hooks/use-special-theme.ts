import { useEffect } from 'react';

import { SongPreview } from '~/interfaces';
import { useBackground } from '~/modules/elements/background-context';
import { backgroundTheme } from '~/modules/elements/layout-with-background';
import useNewYearSongCheck from '~/modules/new-years-eve/use-new-year-song-check';
import { isChristmasSong } from '~/modules/songs/utils/special-songs-theme-checks';
import useChristmasEnabled from '~/modules/utils/use-christmas-enabled';
import { BackgroundThemeSetting, useSettingValue } from '~/routes/settings/settings-state';

/** Dresses the game up for the focused song. The theme stays on for singing it and for its results */
export const useSpecialTheme = (songPreview: SongPreview) => {
  const [currentTheme, setCurrentTheme] = useSettingValue(BackgroundThemeSetting);
  const isChristmasEnabled = useChristmasEnabled();
  const isNewYearSong = useNewYearSongCheck();

  let theme: backgroundTheme = 'regular';
  if (isChristmasEnabled && isChristmasSong(songPreview)) theme = 'christmas';
  else if (isNewYearSong(songPreview)) theme = 'new-years-eve';

  useBackground(true, theme);

  useEffect(() => {
    if (currentTheme !== theme) setCurrentTheme(theme);
  }, [currentTheme, theme, setCurrentTheme]);
};
