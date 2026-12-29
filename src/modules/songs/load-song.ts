import { Song, SongPreview } from '~/interfaces';
import { fetchSongPreviewPart, songCatalogUrl } from '~/modules/songs/song-catalog';
import SongDao from '~/modules/songs/songs-service';
import { getUnverifiedSongById } from '~/modules/songs/unverified-songs/api';
import convertTxtToSong from '~/modules/songs/utils/convert-txt-to-song';
import mergeTracks from '~/modules/songs/utils/merge-tracks';
import { processSong } from '~/modules/songs/utils/process-song/process-song';
import toInstrumentalVersion from '~/modules/songs/utils/to-instrumental-version';

export interface LoadSongOptions {
  sourceType?: Song['sourceType'];
  sharedSongId?: string;
  /** Swap in the instrumental's video and timings before processing, so they're processed like the original */
  instrumental?: boolean;
}

const prepareSong = (song: Song, instrumental?: boolean) =>
  processSong(instrumental ? toInstrumentalVersion(song) : song);

/**
 * Loads and processes the full song for any source (built-in, local, shared/unverified). The single
 * loader behind both `useSong` (local play, editor) and the online chart transfer, so the two can't
 * disagree on what a loaded song looks like.
 *
 * Shared songs come back from the API as bare txt, which carries no provenance — the fields the
 * local library rows have natively (`local`, `sourceType`, `sharedSongId`, `isUnverifiedSong`) are
 * stamped on here so downstream checks such as the pause menu's forced rating for unverified songs
 * behave the same however the song was obtained.
 *
 * Resolves to `null` when the song isn't found; callers that can't continue without it throw.
 */
export const loadSongById = async (songId: string, options?: LoadSongOptions): Promise<Song | null> => {
  const prepare = (song: Song) => prepareSong(song, options?.instrumental);

  if (options?.sourceType === 'unverified' && options.sharedSongId) {
    const unverifiedSong = await getUnverifiedSongById(options.sharedSongId);
    const parsedSong = convertTxtToSong(unverifiedSong.songTxt.replaceAll('\\n', '\n'));

    return prepare({
      ...parsedSong,
      local: false,
      sourceType: 'unverified',
      // The API response is the authority on the id, not the caller's copy of it
      sharedSongId: unverifiedSong.sharedSongId,
      isUnverifiedSong: true,
    });
  }

  const loadedSong = await SongDao.get(songId);
  return loadedSong ? prepare(loadedSong) : null;
};

/**
 * Loads a song with only the lines sung during its preview, so browsing the list doesn't download whole songs.
 * Only the catalog serves those: other songs, and the ones served from this origin, are loaded whole.
 */
export const loadSongPreviewPart = async (songPreview: SongPreview, instrumental: boolean): Promise<Song | null> => {
  const { id, local, sourceType, sharedSongId } = songPreview;
  if (!songCatalogUrl || local || sourceType === 'unverified') {
    return loadSongById(id, { sourceType, sharedSongId, instrumental });
  }

  const { gap, bpm, tracks: parts } = await fetchSongPreviewPart(id);
  if (!parts.some(({ sections }) => sections.length)) return null;
  const tracks = parts.map(({ sections }) => ({ sections, changes: [] }));

  return prepareSong(
    {
      ...songPreview,
      gap,
      bpm,
      bar: 4,
      tracks,
      mergedTrack: mergeTracks(tracks, { gap, bpm } as Song),
      unsupportedProps: [],
    },
    instrumental,
  );
};
