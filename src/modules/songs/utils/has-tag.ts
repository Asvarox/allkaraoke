import { SongPreview } from '~/interfaces';
import clearString from '~/modules/utils/clear-string';

export default function hasTag(song: Pick<SongPreview, 'tags'>, tag: string) {
  return !!song.tags?.some((songTag) => clearString(songTag) === clearString(tag));
}
