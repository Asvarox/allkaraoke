import { ComponentProps } from 'react';

import { Icon, IconName } from '~/modules/elements/akui/icon';
import events from '~/modules/game-events/game-events';
import { useEventListener } from '~/modules/game-events/hooks';
import usePlayerMicStatus from '~/modules/hooks/players/use-player-mic-status';
import { useOnlineConnectionStatus } from '~/modules/online/client/hooks';
import { PlayerNumber } from '~/modules/players/player-number';
import PlayersManager from '~/modules/players/players-manager';
import { RemoteMicrophoneInputSource } from '~/routes/select-input/input-sources/remote';
import { cn } from '~/utils/cn';

import Ping from './ping';

interface Props extends ComponentProps<'div'> {
  playerNumber: PlayerNumber;
  tooltipPosition?: 'start' | 'end';
}

const CONNECTION_ICONS = {
  ok: 'ic:baseline-signal-cellular-alt',
  // Full bars too, told apart by colour - a single bar is too faint to spot mid-song
  unstable: 'ic:baseline-signal-cellular-alt',
  unavailable: 'ic:baseline-signal-cellular-connected-no-internet-0-bar',
} satisfies Record<string, IconName>;

const LOCAL_MIC_ICONS = {
  ok: 'ic:round-mic',
  unstable: 'ic:round-mic',
  unavailable: 'ic:round-mic-off',
} satisfies Record<string, IconName>;

function PlayerStatus({ playerNumber, tooltipPosition = 'end', className, ...restProps }: Props) {
  const status = usePlayerMicStatus(playerNumber);
  const [onlineStatus] = useOnlineConnectionStatus();
  // Re-render when an input is (re)assigned: the status poll alone won't while the status stays `ok`
  useEventListener(events.playerInputChanged);
  const isRemoteMic = PlayersManager.getPlayer(playerNumber)?.input.source === RemoteMicrophoneInputSource.inputName;
  // Signal bars only where there is a connection to report on; a wired mic just shows a mic
  const icons = isRemoteMic || onlineStatus !== 'disconnected' ? CONNECTION_ICONS : LOCAL_MIC_ICONS;

  return (
    <div
      {...restProps}
      className={cn('relative flex w-full items-center justify-end gap-2', className)}
      data-test="player-mic-status">
      <Ping playerNumber={playerNumber} />
      {status === 'ok' ? (
        <Icon icon={icons.ok} size={6} data-test="status-ok" className="text-default" />
      ) : status === 'unavailable' ? (
        <Icon icon={icons.unavailable} size={6} data-test="status-unavailable" className="text-danger" />
      ) : (
        <Icon icon={icons.unstable} size={6} data-test="status-unstable" className="text-warning" />
      )}
      {status !== 'ok' ? (
        <div
          className={`text-md absolute -top-3 flex w-80 translate-x-4 items-center rounded-xl bg-black/75 p-2 ${
            tooltipPosition === 'end' ? 'right-auto left-full' : 'right-full left-auto'
          }`}>
          {status === 'unavailable' ? (
            <span>
              The device is <strong>disconnected</strong>. Reconnect it, please.
            </span>
          ) : status === 'unstable' ? (
            <span>
              The connection is <strong>unstable</strong>. Check your Wi-Fi signal.
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
export default PlayerStatus;
