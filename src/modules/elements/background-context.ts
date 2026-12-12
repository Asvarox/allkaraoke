import { createContext, useContext, useLayoutEffect } from 'react';

import { backgroundTheme } from '~/modules/elements/layout-with-background';

export const BackgroundContext = createContext({
  visible: true,
  theme: 'regular' as backgroundTheme,
  setVisibility: (_visible: boolean): void => undefined,
  setTheme: (_theme: backgroundTheme): void => undefined,
});
export const useBackground = (shouldBeVisible: boolean, theme: backgroundTheme = 'regular') => {
  const { setVisibility, setTheme } = useContext(BackgroundContext);

  // Layout effects, so the screen's background is in place before its first paint
  useLayoutEffect(() => {
    setVisibility(shouldBeVisible);
  }, [shouldBeVisible, setVisibility]);

  useLayoutEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);
};
