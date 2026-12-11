import React, { CSSProperties, useEffect, useState } from 'react';
import { TwcComponentProps } from 'react-twc';

import { BackgroundContext as BackgroundContext1 } from '~/modules/elements/background-context';
import { ChristmasBackground } from '~/modules/elements/background/christmas';
import { EurovisionBackground } from '~/modules/elements/background/eurovision';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import isE2E from '~/modules/utils/is-e2-e';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';
import { twx } from '~/utils/twx';

import eurovisionBg from './eurovisionbg.svg';

export type backgroundTheme = 'regular' | 'christmas' | 'eurovision' | 'halloween';

// During E2E/screenshot runs the animated gradient is non-deterministic and, being a viewport-sized
// `fixed` element, doesn't cover the area below the fold in `fullPage` captures. Painting a flat
// blue-ish colour on <body> instead keeps screenshots stable and fully covered.
const SCREENSHOT_BACKGROUND = '#1a5dab';

/** The app's regular blue, as a still gradient — the animated background runs over a 400% sized copy of it. */
export const regularBackgroundGradient = 'linear-gradient(to bottom right, #2575cf, #1a5dab, #144a8a, #2575cf)';

const themeStyles: Partial<Record<backgroundTheme, CSSProperties>> & { default: CSSProperties } = {
  default: {
    backgroundImage: regularBackgroundGradient,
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
  const screenshotMode = isE2E();
  const prefersReducedMotion = usePrefersReducedMotion();
  const animateChristmas = graphicLevel === 'high' && !prefersReducedMotion;

  // A theme set before the first frame (the screen the app opens on) shows at once, without the enter transition
  const [firstFrameShown, setFirstFrameShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFirstFrameShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // The Christmas scene transitions in/out, so it stays mounted (over the next theme) until its exit finishes
  const isChristmas = theme === 'christmas';
  const [christmasMounted, setChristmasMounted] = useState(isChristmas);
  const [christmasCovering, setChristmasCovering] = useState(false);
  const [christmasAppear, setChristmasAppear] = useState(false);
  if (isChristmas && !christmasMounted) {
    setChristmasMounted(true);
    setChristmasAppear(firstFrameShown);
    if (!firstFrameShown) setChristmasCovering(true);
  }
  if (!isChristmas && christmasCovering) setChristmasCovering(false);
  const showChristmas = isChristmas || (christmasMounted && animateChristmas);
  // Until the Christmas sky fully fades in, the regular background shows through it
  const backgroundTheme = isChristmas && animateChristmas && !christmasCovering ? 'regular' : theme;

  useEffect(() => {
    if (!screenshotMode) return;
    const previous = document.body.style.background;
    document.body.style.background = SCREENSHOT_BACKGROUND;
    return () => {
      document.body.style.background = previous;
    };
  }, [screenshotMode]);

  return (
    <BackgroundContext1 value={{ visible, setVisibility: setVisible, setTheme, theme }}>
      {visible && !screenshotMode && (
        <div className="fixed inset-0 z-[-1] h-screen w-screen">
          {backgroundTheme === 'eurovision' && <EurovisionBackground />}
          {backgroundTheme === 'regular' && (
            <Background
              data-theme={backgroundTheme}
              data-graphic-level={graphicLevel}
              style={themeStyles[backgroundTheme] ?? themeStyles.default}
            />
          )}
          {showChristmas && (
            <ChristmasBackground
              animate={animateChristmas}
              appear={christmasAppear}
              visible={isChristmas}
              onEntered={() => setChristmasCovering(true)}
              onExited={() => setChristmasMounted(false)}
            />
          )}
        </div>
      )}
      {children}
    </BackgroundContext1>
  );
}

const EscBar = twx.div`h-full scale-y-[4] [background-size:100%_50%] data-[animate=true]:flex-1 data-[animate=true]:animate-[escGradient_46s_linear_infinite]`;

export const EurovisionTheme = () => (
  <EscBar
    data-animate={!global.location?.href.includes('/remote-mic')}
    style={{ backgroundImage: `url(${eurovisionBg})` }}
  />
);

export const BackgroundStatic = twx.div`h-full w-full bg-white`;

type BGProps = TwcComponentProps<'div'> & {
  'data-theme': backgroundTheme;
  'data-graphic-level': ReturnType<typeof GraphicSetting.get>;
};

export const Background = twx(BackgroundStatic)((props: BGProps) => [
  'h-screen w-screen',
  props['data-theme'] === 'halloween' ? 'bg-black' : '',
  props['data-graphic-level'] === 'high' ? 'animate-gradient' : '',
]);
