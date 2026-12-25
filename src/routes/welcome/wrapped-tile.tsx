import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import MenuTile from '~/routes/welcome/menu-tile';
import { useWrappedAvailable } from '~/routes/wrapped/use-wrapped';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

/** The way into Wrapped, shown in its season to those who sang enough */
function WrappedTile({ className }: { className?: string }) {
  const available = useWrappedAvailable();
  const navigate = useSmoothNavigate();

  if (!available) return null;

  return (
    <MenuTile
      name="wrapped"
      label={`Wrapped ${WRAPPED_YEAR}`}
      hint="Your top songs, artists and scores"
      remoteIcon="play"
      onClick={() => navigate('wrapped/')}
      className={className}
    />
  );
}

export default WrappedTile;
