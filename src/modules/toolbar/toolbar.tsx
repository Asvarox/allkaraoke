import { type CSSProperties, PropsWithChildren, useContext, useState } from 'react';

import { Button } from '~/modules/elements/akui/button';
import { Icon } from '~/modules/elements/akui/icon';
import { Tooltip } from '~/modules/elements/tooltip';
import useBreakpoint from '~/modules/hooks/use-breakpoint';
import { useRemoteMicsAvailable } from '~/modules/remote-mic/no-remote-mics';
import FullscreenButton from '~/modules/toolbar/fullscreen';
import QRCodeModal from '~/modules/toolbar/qr-code-modal';
import VolumeMixer from '~/modules/toolbar/volume-mixer';
import { KeyboardHelpContext } from '~/routes/keyboard-help/keyboard-help-context';
import { KeyboardHelpVisibilitySetting, useSettingValue } from '~/routes/settings/settings-state';

type ViewTransitionStyle = CSSProperties & {
  viewTransitionName?: string;
};

const toolbarStyle: ViewTransitionStyle = {
  viewTransitionName: 'toolbar',
};

function Toolbar({ children }: PropsWithChildren) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isHelpVisible, setIsHelpVisible] = useSettingValue(KeyboardHelpVisibilitySetting);
  const { hasContent } = useContext(KeyboardHelpContext);
  const remoteMicsAvailable = useRemoteMicsAvailable();
  // Under md the song list's controls are a size down, so these match them
  const breakpoint = useBreakpoint();
  const size = breakpoint === 'xs' || breakpoint === 'sm' ? 'mini' : 'small';

  const closeModal = () => setIsModalOpen(false);

  return (
    <>
      {remoteMicsAvailable && <QRCodeModal closeModal={closeModal} open={isModalOpen} />}
      <div
        data-toolbar
        className="text-default z-toolbar fixed top-0 right-0 m-0 flex cursor-pointer items-center gap-1 pt-2 pr-2"
        style={toolbarStyle}>
        {children}
        <VolumeMixer size={size} />
        {hasContent && (
          <Tooltip title="Toggle help" place="bottom-end">
            <Button
              size={size}
              type="button"
              // Only where the help itself shows
              className="hidden lg:flex"
              aria-label="Toggle help"
              onClick={() => setIsHelpVisible(!isHelpVisible)}
              data-test="toggle-help"
              leftIcon={<Icon icon={isHelpVisible ? 'ic:baseline-help' : 'ic:outline-help'} />}
            />
          </Tooltip>
        )}
        <FullscreenButton size={size} />
        {remoteMicsAvailable && (
          <Tooltip title="Connect phone" place="bottom-end">
            <Button
              size={size}
              type="button"
              aria-label="Connect phone"
              onClick={() => setIsModalOpen((current) => !current)}
              leftIcon={<Icon icon="ic:baseline-qr-code-2" />}
              data-test="quick-connect-phone"
            />
          </Tooltip>
        )}
      </div>
    </>
  );
}

export default Toolbar;
