import { WrappedPromptYearSetting } from '~/routes/settings/settings-state';

import { WRAPPED_YEAR } from './wrapped-season';

/** Whether the player already knows about this year's Wrapped, from the prompt or by finding it on their own */
export const isWrappedAnnounced = () => WrappedPromptYearSetting.get() === WRAPPED_YEAR;

/** With the browser refusing to store it, this lasts until the page is closed */
export const markWrappedAnnounced = () => {
  try {
    WrappedPromptYearSetting.set(WRAPPED_YEAR);
  } catch (error) {
    console.error('Storing that Wrapped was announced failed', error);
  }
};
