import MenuTile from '~/routes/welcome/menu-tile';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

interface Props {
  onClick: () => void;
  className?: string;
}

/** The way into Wrapped. Rendered by the menu only once there is one, as the tile has to register with its navigation */
function WrappedTile({ onClick, className }: Props) {
  return (
    <MenuTile
      name="wrapped"
      label={`Wrapped ${WRAPPED_YEAR}`}
      hint="Your top songs, artists and scores"
      remoteIcon="play"
      onClick={onClick}
      className={className}
    />
  );
}

export default WrappedTile;
