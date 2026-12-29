import { useEffect, useState } from 'react';

import { Song } from '~/interfaces';
import { LoadSongOptions, loadSongById } from '~/modules/songs/load-song';

export default function useSong(songId: string, options?: LoadSongOptions) {
  const [song, setSong] = useState<Song | null>(null);
  const sourceType = options?.sourceType;
  const sharedSongId = options?.sharedSongId;
  const instrumental = options?.instrumental;
  const source = options?.source;

  useEffect(() => {
    let active = true;
    setSong(null);

    loadSongById(songId, { sourceType, sharedSongId, instrumental, source })
      .then((loaded) => {
        if (active) setSong(loaded);
      })
      .catch(() => {
        if (active) setSong(null);
      });

    return () => {
      active = false;
    };
  }, [songId, sharedSongId, sourceType, instrumental, source]);

  return {
    data: song,
  };
}
