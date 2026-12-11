import { milliseconds, NotesSection, seconds } from '~/interfaces';
import { getLastNoteEnd, getSectionStart } from '~/modules/songs/utils/notes-selectors';

export type SectionTimingIssue = 'starts-before-video' | 'ends-after-video';

/**
 * Whether the section falls outside the video. The end is checked only once the video length is known (non-zero).
 */
export default function getSectionTimingIssue(
  section: NotesSection,
  beatLength: milliseconds,
  gap: milliseconds,
  videoDuration: seconds,
): SectionTimingIssue | null {
  if (getSectionStart(section) * beatLength + gap < 0) return 'starts-before-video';
  if (videoDuration > 0 && getLastNoteEnd(section) * beatLength + gap > videoDuration * 1000) return 'ends-after-video';

  return null;
}
