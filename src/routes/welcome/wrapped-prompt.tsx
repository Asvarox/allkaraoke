import { useEffect, useRef, useState } from 'react';

import ConfirmModal from '~/modules/elements/akui/confirm-modal';
import { useIsKeyboardClaimed } from '~/modules/hooks/use-keyboard-nav';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { WrappedPromptYearSetting } from '~/routes/settings/settings-state';
import { trackWrappedPromptAnswered, trackWrappedPromptShown } from '~/routes/wrapped/wrapped-analytics';
import { PROMPT_ABOVE_RUNS, WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

interface Props {
  songsSung: number;
  /** Another dialog is open. The prompt waits for it to close */
  blocked: boolean;
  onOpenWrapped: () => void;
}

/** Tells those who sang a lot that their Wrapped is there. Once: showing it is enough not to ask again */
function WrappedPrompt({ songsSung, blocked, onOpenWrapped }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  // The buttons still take clicks while the dialog fades out
  const isAnswered = useRef(false);
  // Something from the toolbar might be open as well
  const isKeyboardClaimed = useIsKeyboardClaimed();
  const isDue = songsSung > PROMPT_ABOVE_RUNS && !blocked && !isKeyboardClaimed;

  useEffect(() => {
    if (!isDue || WrappedPromptYearSetting.get() === WRAPPED_YEAR) return;
    WrappedPromptYearSetting.set(WRAPPED_YEAR);
    setIsOpen(true);
    trackWrappedPromptShown(songsSung);
  }, [isDue, songsSung]);

  const answer = (action: 'opened' | 'dismissed') => {
    if (isAnswered.current) return;
    isAnswered.current = true;
    trackWrappedPromptAnswered(songsSung, action);
    if (action === 'opened') onOpenWrapped();
  };

  return (
    <ConfirmModal
      open={isOpen}
      onOpenChange={setIsOpen}
      dataTestPrefix="wrapped-prompt"
      title={`Wrapped ${WRAPPED_YEAR}`}
      description={
        <>
          You sang <strong>{formatter.format(songsSung)} songs</strong> in {WRAPPED_YEAR}. See your top songs and
          artists, best scores and longest sessions.
        </>
      }
      cancelButton={
        <ConfirmModal.CancelButton name="wrapped-prompt-dismiss" isDefault={false}>
          Not now
        </ConfirmModal.CancelButton>
      }
      confirmButton={
        <ConfirmModal.ConfirmButton name="wrapped-prompt-open" isDefault>
          See my stats
        </ConfirmModal.ConfirmButton>
      }
      onCancel={() => answer('dismissed')}
      onConfirm={() => answer('opened')}
    />
  );
}

export default WrappedPrompt;
