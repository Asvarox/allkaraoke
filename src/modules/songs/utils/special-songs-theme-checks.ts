import { Song, SongPreview } from '~/interfaces';
import hasTag from '~/modules/songs/utils/has-tag';
import clearString from '~/modules/utils/clear-string';

export function isChristmasSong(song: SongPreview | Song) {
  return clearString(song.edition ?? '') === 'christmas';
}

export const NEW_YEARS_EVE_TAG = "New Year's Eve";

export function isNewYearsEveSong(song: Pick<SongPreview, 'tags'>) {
  return hasTag(song, NEW_YEARS_EVE_TAG);
}

export const getEurovisionYear = (song: SongPreview | Song) => {
  return (
    song.edition
      ?.toLowerCase()
      .split(',')
      .find((edition) => edition.startsWith('esc '))
      ?.replace('esc ', '')
      ?.trim() ?? undefined
  );
};

export function isEurovisionSong(song: SongPreview | Song) {
  return !!getEurovisionYear(song);
}

export function isHalloweenSong(song: SongPreview | Song) {
  return clearString(song.edition ?? '').includes('halloween');
}
