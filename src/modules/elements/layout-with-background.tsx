import React, { CSSProperties, useEffect, useState } from 'react';
import { TwcComponentProps } from 'react-twc';

import { BackgroundContext as BackgroundContext1 } from '~/modules/elements/background-context';
import { ChristmasBackground } from '~/modules/elements/background/christmas';
import { EurovisionBackground } from '~/modules/elements/background/eurovision';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';
import { NewYearBackground } from '~/modules/new-years-eve/background/new-year-background';
import isE2E from '~/modules/utils/is-e2-e';
import { GraphicSetting, useSettingValue } from '~/routes/settings/settings-state';
import { twx } from '~/utils/twx';

import eurovisionBg from './eurovisionbg.svg';

export type backgroundTheme = 'regular' | 'christmas' | 'eurovision' | 'halloween' | 'new-years-eve';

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

/** Scenes transition in/out, so they stay mounted (over the next theme) until their exit finishes */
const useScene = (isActive: boolean, animate: boolean, firstFrameShown: boolean) => {
  const [mounted, setMounted] = useState(isActive);
  const [covering, setCovering] = useState(false);
  const [appear, setAppear] = useState(false);
  if (isActive && !mounted) {
    setMounted(true);
    setAppear(firstFrameShown);
    if (!firstFrameShown) setCovering(true);
  }
  if (!isActive && covering) setCovering(false);
  // Without the enter transition there's no `onEntered`, as the sky covers everything at once
  if (isActive && !animate && !covering) setCovering(true);

  return {
    isRendered: isActive || (mounted && animate),
    // Until its sky fully fades in, the regular background shows through it
    isEntering: isActive && animate && !covering,
    props: {
      animate,
      appear,
      visible: isActive,
      onEntered: () => setCovering(true),
      onExited: () => setMounted(false),
    },
  };
};

export default function LayoutWithBackgroundProvider({ children }: React.PropsWithChildren) {
  const [visible, setVisible] = useState(true);
  const [theme, setTheme] = useState<backgroundTheme>('regular');
  const [graphicLevel] = useSettingValue(GraphicSetting);
  const screenshotMode = isE2E();
  const prefersReducedMotion = usePrefersReducedMotion();
  const animateScenes = graphicLevel === 'high' && !prefersReducedMotion;

  // A theme set before the first frame (the screen the app opens on) shows at once, without the enter transition
  const [firstFrameShown, setFirstFrameShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFirstFrameShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const christmas = useScene(theme === 'christmas', animateScenes, firstFrameShown);
  const newYear = useScene(theme === 'new-years-eve', animateScenes, firstFrameShown);
  const backgroundTheme = christmas.isEntering || newYear.isEntering ? 'regular' : theme;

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
          {christmas.isRendered && <ChristmasBackground {...christmas.props} />}
          {newYear.isRendered && <NewYearBackground {...newYear.props} />}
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
