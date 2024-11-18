import { css } from '@emotion/react';
import styled from '@emotion/styled';
import { colorSets } from 'modules/GameEngine/Drawing/styles';
import React, { createContext, CSSProperties, useContext, useEffect, useState } from 'react';
import { twc, TwcComponentProps } from 'react-twc';
import { GraphicSetting, useSettingValue } from 'routes/Settings/SettingsState';
import eurovisionBg from './eurovisionbg.svg';

export type backgroundTheme = 'regular' | 'christmas' | 'eurovision' | 'halloween';

export const BackgroundContext = createContext({
  visible: true,
  theme: 'regular' as backgroundTheme,
  setVisibility: (visible: boolean): void => undefined,
  setTheme: (theme: backgroundTheme): void => undefined,
});

export const useBackground = (shouldBeVisible: boolean, theme: backgroundTheme = 'regular') => {
  const { setVisibility, setTheme } = useContext(BackgroundContext);

  useEffect(() => {
    setVisibility(shouldBeVisible);
  }, [shouldBeVisible, setVisibility]);

  useEffect(() => {
    setTheme(theme);
  }, [theme, setTheme]);
};

const themeStyles: Partial<Record<backgroundTheme, CSSProperties>> & { default: CSSProperties } = {
  default: {
    backgroundImage: `linear-gradient(-45deg, ${colorSets.red.stroke}, ${colorSets.blue.text}, ${colorSets.blue.stroke}, ${colorSets.red.stroke})`,
    backgroundSize: '400% 400%',
  },
  halloween: {
    background: 'black',
  },
};

export default function LayoutWithBackgroundProvider({ children }: React.PropsWithChildren) {
  const [visible, setVisible] = useState(true);
  const [theme, setTheme] = useState<backgroundTheme>('regular');
  const [graphicLevel] = useSettingValue(GraphicSetting);

  return (
    <BackgroundContext.Provider value={{ visible, setVisibility: setVisible, setTheme, theme }}>
      {visible && (
        <Background
          data-theme={theme}
          data-graphic-level={graphicLevel}
          style={themeStyles[theme] ?? themeStyles.default}
        />
      )}
      {children}
    </BackgroundContext.Provider>
  );
}

const escBarAnimation = css`
  animation: escGradient 46s linear infinite;
  flex: 1;

  @keyframes escGradient {
    0% {
      background-position: 0% 800%;
    }
    100% {
      background-position: 0% 0%;
    }
  }
`;

const EscBar = styled.div`
  transform: scale(1, 4);

  background-image: url(${eurovisionBg});
  background-size: 100% 50%;
  height: 100%;

  &[data-animate='true'] {
    ${escBarAnimation};
  }
`;

export const EurovisionTheme = () => <EscBar data-animate={!global.location?.href.includes('/remote-mic')} />;

const christmasCss = css`
  background-image: linear-gradient(
    -45deg,
    ${colorSets.christmasGreen.text},
    ${colorSets.christmasGreen.stroke},
    ${colorSets.christmasRed.stroke},
    ${colorSets.christmasRed.stroke}
  );
  background-size: 400% 400%;
`;

const eurovisionCss = css`
  display: flex;
`;
const halloweenCss = css`
  background: black;
`;

const regularCss = css`
  background-image: linear-gradient(
    -45deg,
    ${colorSets.red.stroke},
    ${colorSets.blue.text},
    ${colorSets.blue.stroke},
    ${colorSets.red.stroke}
  );
  background-size: 400% 400%;
`;

export const BackgroundStatic = twc.div`bg-white w-full h-full`;

const backgroundHigh = css`
  animation: gradient 15s ease infinite;
  @keyframes gradient {
    0% {
      background-position: 0% 50%;
    }
    50% {
      background-position: 100% 50%;
    }
    100% {
      background-position: 0% 50%;
    }
  }
`;

type BGProps = TwcComponentProps<'div'> & {
  'data-theme': backgroundTheme;
  'data-graphic-level': ReturnType<typeof GraphicSetting.get>;
};

export const Background = twc(BackgroundStatic)((props: BGProps) => [
  `z-[-1] top-0 fixed`,
  props['data-theme'] === 'halloween' ? 'bg-black' : '',
  props['data-graphic-level'] === 'high' ? 'animate-gradient' : '',
]);
