// Empty when no catalog is configured, so songs load from this origin
export const songCatalogUrl: string = import.meta.env.VITE_APP_SONGS_URL ?? '';

const devToken: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_APP_SONGS_TOKEN : undefined;

export const fetchFromSongCatalog = (path: string) => {
  const url = `${songCatalogUrl}${path}`;

  return devToken ? fetch(url, { headers: { Authorization: `Bearer ${devToken}` } }) : fetch(url);
};

// Browsing the song list loads each focused song for its preview lyrics, so recent ones are kept in memory
const SONG_FILE_CACHE_SIZE = 50;
const songFiles = new Map<string, Promise<string>>();

export const fetchSongFile = (songId: string): Promise<string> => {
  const cached = songFiles.get(songId);
  if (cached) {
    // Re-inserted so the Map's insertion order doubles as least-recently-used order
    songFiles.delete(songId);
    songFiles.set(songId, cached);
    return cached;
  }

  // A failed load is dropped, so the next attempt fetches again
  const drop = () => songFiles.get(songId) === file && songFiles.delete(songId);
  const file: Promise<string> = fetchFromSongCatalog(`/songs/${songId}.txt`).then((response) => {
    if (!response.ok) drop();
    return response.text();
  });
  file.catch(drop);
  songFiles.set(songId, file);
  if (songFiles.size > SONG_FILE_CACHE_SIZE) songFiles.delete(songFiles.keys().next().value!);

  return file;
};
