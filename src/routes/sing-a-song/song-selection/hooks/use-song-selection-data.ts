import { SongPreview } from '~/interfaces';
import useSongIndex from '~/modules/songs/hooks/use-song-index';
import useRecommendedSongs from '~/routes/sing-a-song/song-selection/hooks/use-recommended-songs';

export interface SongSelectionData {
  songs: SongPreview[];
  /** Ids of the songs the Selection playlist recommends */
  popular: string[];
}

/** Everything the song list needs before it can show, or null while any of it is still loading */
export default function useSongSelectionData(): SongSelectionData | null {
  const songIndex = useSongIndex();
  const {
    value: { popular },
    loading,
  } = useRecommendedSongs(songIndex.data);

  if (songIndex.isLoading || loading) return null;

  return { songs: songIndex.data, popular };
}
