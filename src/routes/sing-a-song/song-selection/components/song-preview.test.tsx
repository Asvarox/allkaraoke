import { act, render } from '@testing-library/react';

import { VideoPlayerRef, VideoState } from '~/modules/elements/video-player/index';
import { generateSection, generateSongPreview } from '~/modules/utils/test-utils';
import SongPreviewComponent from '~/routes/sing-a-song/song-selection/components/song-preview';
import { SongPreviewVideoState } from '~/routes/sing-a-song/song-selection/components/use-song-preview-video';

let video: Pick<SongPreviewVideoState, 'player' | 'onStateChange'>;

// The catalog's address is read when its module loads, so it's set before the imports
vi.hoisted(() => vi.stubEnv('VITE_APP_SONGS_URL', 'https://songs.example.com'));
vi.mock('~/routes/sing-a-song/song-selection/components/song-settings/index', () => ({ default: () => null }));
vi.mock('~/routes/sing-a-song/song-selection/components/song-preview-video', () => ({
  default: (props: { video: typeof video }) => {
    video = props.video;
    return null;
  },
}));

const songPreview = { ...generateSongPreview([[generateSection(0, 4, 4)]], { bpm: 120 }), id: 'song-a' };
const songRequests = () =>
  vi
    .mocked(fetch)
    .mock.calls.map(([url]) => String(url))
    .filter((url) => url.startsWith('https://songs.example.com/'));

const changeState = (state: VideoState) => act(async () => video.onStateChange(state));

describe('SongPreviewComponent', () => {
  beforeEach(() => {
    // The player stays at 0, so notes start later: happy-dom can't cancel the animations of words on screen
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('/preview.json')
        ? Response.json({ gap: 0, bpm: 120, tracks: [{ sections: [generateSection(480, 4, 4)] }] })
        : new Response('#ARTIST:a\n#TITLE:b\n#BPM:120\n#GAP:0\n: 400 4 1 Whole\nE'),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('downloads the whole song only once it plays after the preview', async () => {
    render(
      <SongPreviewComponent
        songPreview={songPreview}
        onPlay={vi.fn()}
        keyboardControl={false}
        onExitKeyboardControl={vi.fn()}
        top={0}
        left={0}
        width={300}
        height={200}
        isPopular={false}
        onExpand={vi.fn()}
      />,
    );
    video.player.current = {
      loadVideoById: vi.fn(),
      playVideo: vi.fn(),
      pauseVideo: vi.fn(),
      setSize: vi.fn(),
      getCurrentTime: async () => 0,
    } as unknown as VideoPlayerRef;
    expect(songRequests()).toEqual([]);

    await changeState(VideoState.PLAYING);
    await changeState(VideoState.ENDED);
    await changeState(VideoState.PLAYING);
    expect(songRequests()).toEqual(['https://songs.example.com/songs/song-a/preview.json?from=song-selection']);

    await changeState(VideoState.ENDED);
    await changeState(VideoState.PLAYING);
    await vi.waitFor(() =>
      expect(songRequests()).toEqual([
        'https://songs.example.com/songs/song-a/preview.json?from=song-selection',
        'https://songs.example.com/songs/song-a.txt?from=song-selection',
      ]),
    );
  });
});
