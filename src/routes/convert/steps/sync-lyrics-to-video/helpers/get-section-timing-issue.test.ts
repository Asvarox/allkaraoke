import { NotesSection } from '~/interfaces';
import { generateSection } from '~/modules/utils/test-utils';

import getSectionTimingIssue from './get-section-timing-issue';

const section = (start: number) => generateSection(start, 0, 1000) as NotesSection;

// Sections of 1000 one-beat notes, with a beat length of 1ms
describe('getSectionTimingIssue', () => {
  it('returns null for a section within the video', () => {
    expect(getSectionTimingIssue(section(1000), 1, 0, 10)).toBeNull();
  });

  it('flags a section that starts in negative time', () => {
    expect(getSectionTimingIssue(section(100), 1, -500, 10)).toBe('starts-before-video');
  });

  it('flags a section that ends after the video', () => {
    expect(getSectionTimingIssue(section(9000), 1, 500, 10)).toBe('ends-after-video');
  });

  it('skips the end check while the video length is unknown', () => {
    expect(getSectionTimingIssue(section(9000), 1, 500, 0)).toBeNull();
  });
});
