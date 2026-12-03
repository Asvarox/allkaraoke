import tinycolor from 'tinycolor2';

import { backgroundTheme } from '~/modules/elements/layout-with-background';

export const christmasGreenFillBase = tinycolor('rgb(52, 166, 95)');
export const christmasGreenStrokeBase = tinycolor('rgb(15, 138, 95)');
export const christmasRedFillBase = tinycolor('rgb(245, 98, 77)');
export const christmasRedStrokeBase = tinycolor('rgb(204, 35, 30)');

export const eurovisionGreenFillBase = tinycolor('#2cfd79');
export const eurovisionYellowStrokeBase = tinycolor(eurovisionGreenFillBase.toRgbString()).darken(15);
export const eurovisionPinkFillBase = tinycolor('#fb47e5');
export const eurovisionPinkStrokeBase = tinycolor(eurovisionPinkFillBase.toRgbString()).darken(15);
export const eurovisionRedFillBase = tinycolor('#ff0400');
export const eurovisionRedStrokeBase = tinycolor(eurovisionRedFillBase.toRgbString()).darken(15);
export const eurovisionBlueFillBase = tinycolor('#13dad6');
export const eurovisionBlueStrokeBase = tinycolor(eurovisionBlueFillBase.toRgbString()).darken(15);
export const eurovisionVioletFillBase = tinycolor('rgb(102, 44, 182)');
export const eurovisionVioletStrokeBase = tinycolor(eurovisionVioletFillBase.toRgbString()).darken(15);

export const blueFillBase = tinycolor('rgb(0, 153, 255)');
export const blueStrokeBase = tinycolor('rgb(0, 77, 128)');

export const redFillBase = tinycolor('rgb(255, 54, 54)');
export const redStrokeBase = tinycolor('rgb(117, 25, 25)');

export const goldFillBase = tinycolor('rgb(255, 213, 0)');
export const goldStrokeBase = tinycolor('rgb(255, 183, 0)');

const alpha = (color: tinycolor.Instance, a: number) => color.setAlpha(a).toRgbString();

const colorSet = (fillBase: tinycolor.Instance, strokeBase: tinycolor.Instance) => ({
  text: alpha(fillBase, 1),
  stroke: alpha(strokeBase, 1),
  star: {
    fill: alpha(goldStrokeBase, 0.5),
    stroke: alpha(goldStrokeBase, 0),
    lineWidth: 1,
  },
  perfect: {
    fill: alpha(fillBase, 1),
    stroke: 'white',
    lineWidth: 1,
  },
  starPerfect: {
    fill: alpha(goldFillBase, 1),
    stroke: alpha(goldStrokeBase, 1),
    lineWidth: 2,
  },
  hit: {
    fill: alpha(fillBase, 0.9),
    stroke: alpha(strokeBase, 0),
    lineWidth: 1,
  },
  miss: {
    fill: alpha(fillBase, 0.25),
    stroke: alpha(strokeBase, 1),
    lineWidth: 1,
  },
});

export const colorSets = {
  blue: colorSet(blueFillBase, blueStrokeBase),
  red: colorSet(redFillBase, redStrokeBase),
  green: colorSet(tinycolor('rgb(0,183,0)'), tinycolor('rgb(0,84,0)')),
  yellow: colorSet(tinycolor('rgb(239,209,0)'), tinycolor('rgb(114,84,0)')),

  christmasGreen: colorSet(tinycolor('rgb(76,178,44)'), tinycolor('rgb(18, 104, 40)')),
  christmasRed: colorSet(tinycolor('rgb(224,62,72)'), tinycolor('rgb(158, 30, 42)')),
  christmasBlue: colorSet(tinycolor('rgb(87 140 190)'), tinycolor('rgb(34 53 90)')),
  christmasGold: colorSet(tinycolor('rgb(206, 172, 92)'), tinycolor('rgb(129,108,58)')),

  halloweenOrange: colorSet(tinycolor('#fd9702'), tinycolor('#ff7100')),
  halloweenViolet: colorSet(tinycolor('#e102ff'), tinycolor('#ae03ff')),
  halloweenRed: colorSet(redFillBase, redStrokeBase),
  halloweenGreen: colorSet(tinycolor('rgb(0,183,0)'), tinycolor('rgb(0,84,0)')),

  eurovisionGreen: colorSet(eurovisionGreenFillBase, eurovisionYellowStrokeBase),
  eurovisionPink: colorSet(eurovisionPinkFillBase, eurovisionPinkStrokeBase),
  eurovisionRed: colorSet(eurovisionRedFillBase, eurovisionRedStrokeBase),
  eurovisionBlue: colorSet(eurovisionBlueFillBase, eurovisionBlueStrokeBase),
  eurovisionViolet: colorSet(eurovisionVioletFillBase, eurovisionVioletStrokeBase),
  eurovisionOrange: colorSet(tinycolor('#ff9d00'), tinycolor('#ff9d00').darken(15)),

  pink: colorSet(tinycolor('rgb(255, 54, 201)'), tinycolor('rgb(128, 0, 96)')),
  orange: colorSet(tinycolor('rgb(255, 146, 54)'), tinycolor('rgb(128, 62, 0)')),

  christmasViolet: colorSet(tinycolor('rgb(130, 63, 168)'), tinycolor('rgb(76, 27, 105)')),
  christmasSilver: colorSet(tinycolor('rgb(158, 176, 184)'), tinycolor('rgb(84, 100, 107)')),

  halloweenBlue: colorSet(blueFillBase, blueStrokeBase),
  halloweenGold: colorSet(goldFillBase, goldStrokeBase),
};

let playerColors = [colorSets.blue, colorSets.red, colorSets.green, colorSets.yellow, colorSets.pink, colorSets.orange];

const styles = {
  colors: {
    players: playerColors,
    lines: {
      normal: {
        fill: 'rgba(127, 127, 127, .7)',
        stroke: 'black',
        lineWidth: 1,
      },
      star: {
        fill: 'rgba(158, 144, 106, 1)',
        stroke: alpha(goldStrokeBase, 1),
        lineWidth: 1,
      },
      freestyle: {
        fill: 'rgba(255, 255, 255, 0.1)',
        stroke: 'black',
        lineWidth: 2,
      },
    },
    text: {
      active: 'rgb(255, 165, 0)',
      // Tailwind's `slate-100`. Slightly off pure white: it's the colour the `typography` utility
      // has always rendered, and now the single source both that utility and `text-default` read
      // from, so "default text colour" has exactly one value across canvas and DOM.
      default: 'oklch(96.8% 0.007 247.896)',
      // Plain white at 70%, rather than a fixed grey: de-emphasised text sits on top of whatever the
      // screen is showing — the app's blue, a dark card, the song's own video — and letting the
      // backdrop tint it keeps it in key with each. Still a clear step below `default`, which is
      // what keeps the next lyrics line reading as "not yours yet" while it is being sung towards.
      // `rgba` rather than a Tailwind opacity modifier: the canvas reads this same value.
      inactive: 'rgba(255, 255, 255, 0.7)',
    },
  },
};

type ColorSet = ReturnType<typeof colorSet>;
// One color set per player, up to MAX_SUPPORTED_PLAYERS (6)
type PlayerColorSets = [ColorSet, ColorSet, ColorSet, ColorSet, ColorSet, ColorSet];

const colorThemes: Record<backgroundTheme, PlayerColorSets> = {
  christmas: [
    colorSets.christmasGreen,
    colorSets.christmasRed,
    colorSets.christmasBlue,
    colorSets.christmasGold,
    colorSets.christmasViolet,
    colorSets.christmasSilver,
  ],
  eurovision: [
    colorSets.eurovisionBlue,
    colorSets.eurovisionRed,
    colorSets.eurovisionGreen,
    colorSets.eurovisionPink,
    colorSets.eurovisionViolet,
    colorSets.eurovisionOrange,
  ],
  halloween: [
    colorSets.halloweenOrange,
    colorSets.halloweenViolet,
    colorSets.halloweenRed,
    colorSets.halloweenGreen,
    colorSets.halloweenBlue,
    colorSets.halloweenGold,
  ],
  regular: [colorSets.blue, colorSets.red, colorSets.green, colorSets.yellow, colorSets.pink, colorSets.orange],
};

export const switchToTheme = (theme: backgroundTheme) => {
  if (playerColors[0] !== colorThemes[theme][0]) {
    playerColors = colorThemes[theme];
    styles.colors.players = playerColors;
  }
};

export default styles;
