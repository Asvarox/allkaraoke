import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, vitest } from 'vitest';

import { SongPreview } from '~/interfaces';
import { VideoPlayerRef, VideoState } from '~/modules/elements/video-player/index';
import {
  useIsSearchSettling,
  useSongPreviewVideo,
} from '~/routes/sing-a-song/song-selection/components/use-song-preview-video';

vitest.mock('~/modules/utils/use-feature-flag', () => ({ default: () => false }));

const songs = Object.fromEntries(
  ['a', 'b', 'c'].map((id) => [id, { id, video: `video-${id}`, videoGap: 0, previewStart: 10 } as SongPreview]),
);

type PreviewProps = { songId: string; search: string; isPaused?: boolean };

const renderPreview = () => {
  const loadVideoById = vitest.fn();
  const pauseVideo = vitest.fn();
  const thumbnailRef = { current: null };
  const hook = renderHook(
    ({ songId, search, isPaused }: PreviewProps) => {
      const isSearchSettling = useIsSearchSettling(search);
      const video = useSongPreviewVideo(songs[songId], thumbnailRef, isSearchSettling, isPaused);
      video.player.current ??= {
        loadVideoById,
        playVideo: vitest.fn(),
        pauseVideo,
        setSize: vitest.fn(),
      } as unknown as VideoPlayerRef;
      return video;
    },
    { initialProps: { songId: 'a', search: '' } as PreviewProps },
  );
  const loadedVideos = () => loadVideoById.mock.calls.map(([options]) => options.videoId);
  const wait = (ms: number) => act(() => vitest.advanceTimersByTime(ms));
  return { ...hook, loadedVideos, pauseVideo, wait };
};

describe('useSongPreviewVideo', () => {
  beforeEach(() => vitest.useFakeTimers());
  afterEach(() => vitest.useRealTimers());

  it('loads the focused song after the debounce when browsing', () => {
    const { rerender, loadedVideos, wait } = renderPreview();
    wait(0);
    expect(loadedVideos()).toEqual(['video-a']);

    rerender({ songId: 'b', search: '' });
    wait(350);
    expect(loadedVideos()).toEqual(['video-a', 'video-b']);
  });

  it('hides and stops the video while paused, and loads it again for the same song', () => {
    const { result, rerender, loadedVideos, pauseVideo, wait } = renderPreview();
    wait(0);
    act(() => result.current.onStateChange(VideoState.PLAYING));
    expect(result.current.showVideo).toBe(true);

    rerender({ songId: 'a', search: '', isPaused: true });
    expect(result.current.showVideo).toBe(false);
    wait(350);
    expect(pauseVideo).toHaveBeenCalledOnce();

    rerender({ songId: 'a', search: '', isPaused: false });
    wait(350);
    expect(loadedVideos()).toEqual(['video-a', 'video-a']);
  });

  it('does not load a song passed over on the way to a pause', () => {
    const { rerender, loadedVideos, wait } = renderPreview();
    wait(0);

    rerender({ songId: 'b', search: '' });
    wait(100);
    rerender({ songId: 'b', search: '', isPaused: true });
    wait(1000);
    expect(loadedVideos()).toEqual(['video-a']);
  });

  it('waits for the search text to settle before loading the first result', () => {
    const { rerender, loadedVideos, wait } = renderPreview();
    wait(0);

    rerender({ songId: 'b', search: 'q' });
    wait(500);
    rerender({ songId: 'c', search: 'qu' });
    wait(500);
    expect(loadedVideos()).toEqual(['video-a']);

    wait(500);
    expect(loadedVideos()).toEqual(['video-a', 'video-c']);
  });

  it('keeps waiting when the search text returns to an earlier value', () => {
    const { rerender, loadedVideos, wait } = renderPreview();
    rerender({ songId: 'a', search: 'q' });
    wait(1000);

    rerender({ songId: 'b', search: 'qu' });
    wait(500);
    rerender({ songId: 'b', search: 'q' });
    wait(500);
    expect(loadedVideos()).toEqual(['video-a']);

    wait(500);
    expect(loadedVideos()).toEqual(['video-a', 'video-b']);
  });

  it('does not reload the playing video when the search settles on the same song', () => {
    const { rerender, loadedVideos, wait } = renderPreview();
    wait(0);

    rerender({ songId: 'a', search: 'abc' });
    wait(1000);
    expect(loadedVideos()).toEqual(['video-a']);
  });

  it('shows the playing video again when the focus comes back to it while the search settles', () => {
    const { result, rerender, wait } = renderPreview();
    wait(0);
    act(() => result.current.onStateChange(VideoState.PLAYING));
    expect(result.current.showVideo).toBe(true);

    rerender({ songId: 'b', search: 'q' });
    wait(400);
    expect(result.current.showVideo).toBe(false);

    rerender({ songId: 'a', search: 'qu' });
    expect(result.current.showVideo).toBe(true);
  });

  it('loops the playing video, not a result still waiting for the search to settle', () => {
    const { result, rerender, loadedVideos, wait } = renderPreview();
    wait(0);

    rerender({ songId: 'b', search: 'q' });
    wait(400);
    act(() => result.current.onStateChange(VideoState.ENDED));
    expect(loadedVideos()).toEqual(['video-a', 'video-a']);
  });
});
