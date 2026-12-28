import { SongPreview } from '~/interfaces';
import { useIsNewYearPreviewed } from '~/modules/new-years-eve/new-year-clock';
import { isNewYearsEveSong } from '~/modules/songs/utils/special-songs-theme-checks';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import useFeatureFlag from '~/modules/utils/use-feature-flag';

/** Tells if a song is from the New Year's Eve playlist. In the local preview every song is, as none may be tagged */
export default function useNewYearSongCheck() {
  const isEnabled = useFeatureFlag(FeatureFlags.NewYearsEve);
  const isPreviewed = useIsNewYearPreviewed();

  return (song: SongPreview) => isEnabled && (isPreviewed || isNewYearsEveSong(song));
}
