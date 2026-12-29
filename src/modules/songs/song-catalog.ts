import { NotesSection, Song } from '~/interfaces';

export const songCatalogUrl: string = import.meta.env.VITE_APP_SONGS_URL ?? '';

const devToken: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_APP_SONGS_TOKEN : undefined;

/** The part of the game asking for a song, kept in the catalog's request log */
export type SongRequestSource =
  | 'song-selection'
  | 'game'
  | 'online'
  | 'edit-song'
  | 'edit-song-list'
  | 'share-songs'
  | 'score-fix'
  | 'dev-merge-tracks';

export const fetchFromSongCatalog = (path: string, source?: SongRequestSource) => {
  const url = `${songCatalogUrl}${path}${songCatalogUrl && source ? `?from=${source}` : ''}`;

  return devToken ? fetch(url, { headers: { Authorization: `Bearer ${devToken}` } }) : fetch(url);
};

// Browsing the song list loads each focused song's preview lyrics, so recent files are kept in memory
const SONG_FILE_CACHE_SIZE = 50;
const songFiles = new Map<string, Promise<string>>();

const fetchCachedFile = (path: string, source?: SongRequestSource): Promise<string> => {
  const cached = songFiles.get(path);
  if (cached) {
    // Re-inserted so the Map's insertion order doubles as least-recently-used order
    songFiles.delete(path);
    songFiles.set(path, cached);
    return cached;
  }

  // A failed load is dropped, so the next attempt fetches again
  const drop = () => songFiles.get(path) === file && songFiles.delete(path);
  const file: Promise<string> = fetchFromSongCatalog(path, source).then((response) => {
    if (!response.ok) drop();
    return response.text();
  });
  file.catch(drop);
  songFiles.set(path, file);
  if (songFiles.size > SONG_FILE_CACHE_SIZE) songFiles.delete(songFiles.keys().next().value!);

  return file;
};

export const fetchSongFile = (songId: string, source?: SongRequestSource) =>
  fetchCachedFile(`/songs/${songId}.txt`, source);

/** Only the lines sung during the song's preview. A track silent during it has no sections */
export interface SongPreviewPart extends Pick<Song, 'gap' | 'bpm'> {
  tracks: Array<{ sections: NotesSection[] }>;
}

export const fetchSongPreviewPart = async (songId: string, source?: SongRequestSource): Promise<SongPreviewPart> =>
  JSON.parse(await fetchCachedFile(`/songs/${songId}/preview.json`, source));
