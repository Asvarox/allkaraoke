import { renderHook } from '@testing-library/react';

import { SongPreview } from '~/interfaces';
import useChristmasEnabled from '~/modules/utils/use-christmas-enabled';
import useFeatureFlag from '~/modules/utils/use-feature-flag';
import { BackgroundThemeSetting } from '~/routes/settings/settings-state';
import { useSpecialTheme } from '~/routes/sing-a-song/song-selection/hooks/use-special-theme';

vi.mock('~/modules/utils/use-feature-flag', () => ({ default: vi.fn(() => true) }));
vi.mock('~/modules/utils/use-christmas-enabled', () => ({ default: vi.fn(() => true) }));

const song = (data: Partial<SongPreview> = {}) => ({ id: 'song', ...data }) as SongPreview;
const newYearSong = song({ tags: ["New Year's Eve"] });
const christmasSong = song({ edition: 'Christmas' });

const setup = (initialSong: SongPreview) =>
  renderHook(({ current }) => useSpecialTheme(current), { initialProps: { current: initialSong } });

describe('useSpecialTheme', () => {
  beforeEach(() => {
    BackgroundThemeSetting.set('regular');
    vi.mocked(useFeatureFlag).mockReturnValue(true);
    vi.mocked(useChristmasEnabled).mockReturnValue(true);
  });

  it('should follow the focused song', () => {
    const { rerender } = setup(newYearSong);
    expect(BackgroundThemeSetting.get()).toEqual('new-years-eve');

    rerender({ current: christmasSong });
    expect(BackgroundThemeSetting.get()).toEqual('christmas');

    rerender({ current: song() });
    expect(BackgroundThemeSetting.get()).toEqual('regular');
  });

  it('should pick Christmas for a song that is both', () => {
    setup(song({ edition: 'Christmas', tags: ["New Year's Eve"] }));

    expect(BackgroundThemeSetting.get()).toEqual('christmas');
  });

  it('should keep the theme when the song selection is left for singing', () => {
    const { unmount } = setup(newYearSong);

    unmount();

    expect(BackgroundThemeSetting.get()).toEqual('new-years-eve');
  });

  it('should leave Christmas songs regular when the Christmas features are off', () => {
    vi.mocked(useChristmasEnabled).mockReturnValue(false);
    const { rerender } = setup(christmasSong);
    expect(BackgroundThemeSetting.get()).toEqual('regular');

    rerender({ current: song({ edition: 'Christmas', tags: ["New Year's Eve"] }) });
    expect(BackgroundThemeSetting.get()).toEqual('new-years-eve');
  });

  it('should leave New Year songs regular when the feature flag is off', () => {
    vi.mocked(useFeatureFlag).mockReturnValue(false);
    setup(newYearSong);

    expect(BackgroundThemeSetting.get()).toEqual('regular');
  });
});
