import { milliseconds } from '~/interfaces';
import { getNextNewYear } from '~/modules/new-years-eve/new-year-phase';
import { Setting, useSettingValue } from '~/routes/settings/settings-state';

/** How far the clock is moved to preview the New Year's night locally; null when it isn't */
export const NewYearPreviewSetting = new Setting<milliseconds | null>('new-year-preview', null, 'session');

/** The player's local time, moved by the preview in development only */
export const getNewYearNow = () =>
  new Date(Date.now() + (import.meta.env.DEV ? (NewYearPreviewSetting.get() ?? 0) : 0));

/** Moves the clock to the given distance from the next midnight of the 1st of January; negative is before it */
export const previewNewYearAt = (msFromMidnight: milliseconds) => {
  const now = new Date();
  NewYearPreviewSetting.set(getNextNewYear(now).getTime() + msFromMidnight - now.getTime());
};

export const useIsNewYearPreviewed = () => {
  const [offset] = useSettingValue(NewYearPreviewSetting);

  return import.meta.env.DEV && offset !== null;
};
