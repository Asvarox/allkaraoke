import { Setting } from '~/routes/settings/settings-state';

/** Kept for the session only, so the next New Year's Eve starts with the countdown visible */
export const NewYearHiddenSetting = new Setting<boolean>('new-year-hidden', false, 'session');
