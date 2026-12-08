import { PropsWithChildren, ReactNode, useEffect, useState } from 'react';

import { RegisterFunc } from '~/modules/hooks/use-keyboard-nav';
import { useMicrophoneStatus } from '~/modules/user-media/hooks';

import MicAccessNotice from './mic-access-notice';

interface Props extends PropsWithChildren {
  /**
   * The screen as it looks before the microphone can be read — skeletons sized like `children`. It
   * stands in while the permission resolves and stays under the "no access" notice, so granting
   * access swaps it for the real thing without anything moving. A screen whose children don't need
   * the permission can pass them here too, keeping the same tree mounted across the switch.
   */
  placeholder: ReactNode;
  /** One line on what this screen needs the microphone for, shown in the notice. */
  reason: ReactNode;
  /** The screen's keyboard nav, so the notice's button can be reached without a pointer. */
  register: RegisterFunc;
}

const UserMediaEnabled = ({ children, placeholder, reason, register }: Props) => {
  const status = useMicrophoneStatus();
  // Debounce the notice: the permission status often resolves within a few hundred ms,
  // and flashing the "allow microphone access" info for a frame looks broken
  const [showNotice, setShowNotice] = useState(false);
  useEffect(() => {
    if (status === 'accepted') {
      setShowNotice(false);
      return;
    }
    const timeout = setTimeout(() => setShowNotice(true), 500);
    return () => clearTimeout(timeout);
  }, [status]);

  // Once closed the instructions stay closed until asked for again: the card still says when the
  // request turned into a block, without the panel springing back open under the user
  const [dismissed, setDismissed] = useState(false);
  const instructionsOpen = showNotice && status !== 'accepted' && !dismissed;

  const granted = status === 'accepted';

  // One wrapper in every state, with the parent's gap, so the content keeps its position in the tree
  // (and its layout) whether it's the placeholder or the real thing.
  return (
    <div className="relative flex flex-col gap-[inherit]">
      {granted ? children : placeholder}
      {!granted && showNotice && (
        <MicAccessNotice
          expanded={instructionsOpen}
          onExpand={() => setDismissed(false)}
          onCollapse={() => setDismissed(true)}
          reason={reason}
          register={register}
        />
      )}
    </div>
  );
};
export default UserMediaEnabled;
