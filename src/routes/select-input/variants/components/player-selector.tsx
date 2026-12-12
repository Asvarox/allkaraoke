import { Menu } from '~/modules/elements/akui/menu';
import { Switcher } from '~/modules/elements/switcher';
import { PlayerMicCheck } from '~/modules/elements/volume-indicator';
import useKeyboardNav from '~/modules/hooks/use-keyboard-nav';
import { PlayerEntity } from '~/modules/players/players-manager';
import { useMicrophoneList } from '~/routes/select-input/hooks/use-microphone-list';
import { usePlayerInput } from '~/routes/select-input/hooks/use-player-input';
import { twx } from '~/utils/twx';

interface Props {
  player: PlayerEntity;
  inputs: ReturnType<typeof useMicrophoneList>;
  register: ReturnType<typeof useKeyboardNav>['register'];
  readonly: boolean;
  blockSourceChange?: boolean;
}

export const PlayerSelector = (props: Props) => {
  const player = props.player;
  const [source, cycleSource, input, cycleInput] = usePlayerInput(player.number, props.inputs);

  return (
    <>
      {props.blockSourceChange ? (
        <Header>
          <span className="ph-no-capture typography text-lg">{player.getName()} Input</span>
          <Menu.HelpText>(click to change)</Menu.HelpText>
        </Header>
      ) : (
        <SwitcherWithPlayerHeader
          {...(props.readonly ? {} : props.register(`player-${player.number}-source`, () => cycleSource()))}
          label={<span className="ph-no-capture">{player.getName()} Source</span>}
          value={source}
          disabled={props.readonly}
        />
      )}
      <SwitcherWithMicCheck
        {...(props.readonly ? {} : props.register(`player-${player.number}-input`, cycleInput))}
        label="Input"
        disabled={props.readonly}
        value={input?.label}>
        <PlayerMicCheck
          playerNumber={player.number}
          className="m-[2.5px] h-[calc(100%-5px)]! w-1/2 rounded-[9.5px] opacity-75"
        />
      </SwitcherWithMicCheck>
    </>
  );
};

/** The rows a player's selector will show, while the inputs can't be listed yet. */
export const PlayerSelectorPlaceholder = ({
  player,
  blockSourceChange,
}: Pick<Props, 'player' | 'blockSourceChange'>) => (
  <>
    {blockSourceChange ? (
      <Header>
        <span className="ph-no-capture typography text-lg">{player.getName()} Input</span>
        <Menu.HelpText>(click to change)</Menu.HelpText>
      </Header>
    ) : (
      <SwitcherWithPlayerHeader
        label={<span className="ph-no-capture">{player.getName()} Source</span>}
        value={null}
        loading
      />
    )}
    <SwitcherWithMicCheck label="Input" value={null} loading />
  </>
);

const SwitcherWithMicCheck = twx(Switcher)`relative`;

const SwitcherWithPlayerHeader = twx(Switcher)`bg-none`;

const Header = twx.div`flex items-end justify-between`;
export default PlayerSelector;
