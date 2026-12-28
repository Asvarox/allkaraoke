import { useContext } from 'react';

import { KeyboardHelpContext } from '~/routes/keyboard-help/keyboard-help-context';
import {
  KeyboardHelpVisibilitySetting,
  MobilePhoneModeSetting,
  useSettingValue,
} from '~/routes/settings/settings-state';

/** Whether the keyboard help takes the bottom left corner, on the screens wide enough for it */
export default function useKeyHelpShown() {
  const [isOn] = useSettingValue(KeyboardHelpVisibilitySetting);
  const [mobilePhoneMode] = useSettingValue(MobilePhoneModeSetting);
  const { hasContent } = useContext(KeyboardHelpContext);

  return hasContent && isOn && !mobilePhoneMode;
}
