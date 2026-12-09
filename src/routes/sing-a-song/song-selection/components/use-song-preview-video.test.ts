import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, vitest } from 'vitest';

import { SongPreview } from '~/interfaces';
import { VideoPlayerRef } from '~/modules/elements/video-player/index';
import { useSongPreviewVideo } from '~/routes/sing-a-song/song-selection/components/use-song-preview-video';

vitest.mock('~/modules/utils/use-feature-flag', () => ({ default: () => false }));

const songs = Object.fromEntries(
  ['a', 'b', 'c'].map((id) => [id, { id, video: `video-${id}`, videoGap: 0, previewStart: 10 } as SongPreview]),
);
const song = (id: string) => songs[id];

const renderPreview = () => {
  const loadVideoById = vitest.fn();
  const thumbnailRef = { current: null };
  const hook = renderHook(
    ({ songPreview, search }) => {
      const video = useSongPreviewVideo(songPreview, thumbnailRef, search);
      video.player.current ??= {
        loadVideoById,
        playVideo: vitest.fn(),
        setSize: vitest.fn(),
      } as unknown as VideoPlayerRef;
      return video;
    },
    { initialProps: { songPreview: song('a'), search: '' } },
  );
  const loadedVideos = () => loadVideoById.mock.calls.map(([options]) => options.videoId);
  return { ...hook, loadedVideos };
};

describe('useSongPreviewVideo', () => {
  beforeEach(() => vitest.useFakeTimers());
  afterEach(() => vitest.useRealTimers());

  it('loads the focused song after the debounce when browsing', () => {
    const { rerender, loadedVideos } = renderPreview();
    act(() => vitest.advanceTimersByTime(0));
    expect(loadedVideos()).toEqual(['video-a']);

    rerender({ songPreview: song('b'), search: '' });
    act(() => vitest.advanceTimersByTime(350));
    expect(loadedVideos()).toEqual(['video-a', 'video-b']);
  });

  it('waits for the search text to settle before loading the first result', () => {
    const { rerender, loadedVideos } = renderPreview();
    act(() => vitest.advanceTimersByTime(0));

    rerender({ songPreview: song('b'), search: 'q' });
    act(() => vitest.advanceTimersByTime(500));
    rerender({ songPreview: song('c'), search: 'qu' });
    act(() => vitest.advanceTimersByTime(500));
    expect(loadedVideos()).toEqual(['video-a']);

    act(() => vitest.advanceTimersByTime(500));
    expect(loadedVideos()).toEqual(['video-a', 'video-c']);
  });

  it('does not reload the playing video when the search settles on the same song', () => {
    const { rerender, loadedVideos } = renderPreview();
    act(() => vitest.advanceTimersByTime(0));

    rerender({ songPreview: song('a'), search: 'abc' });
    act(() => vitest.advanceTimersByTime(1000));
    expect(loadedVideos()).toEqual(['video-a']);
  });
});
