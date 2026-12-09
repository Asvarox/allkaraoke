import { RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { SongPreview } from '~/interfaces';
import { VideoPlayerRef, VideoState } from '~/modules/elements/video-player/index';
import useDebounce from '~/modules/hooks/use-debounce';
import { fromInstrumentalTime, toInstrumentalTime } from '~/modules/songs/utils/to-instrumental-version';
import usePlayInstrumental from '~/routes/sing-a-song/song-selection/components/song-settings/use-play-instrumental';

const PREVIEW_LENGTH = 30;
// After the preview loops this many times, the whole song plays (still looped)
const PREVIEW_PLAYS_BEFORE_FULL_SONG = 2;
const DEBOUNCE_MS = 350;
// Each key press can change the first result. Loading its video is heavy (in Safari the YouTube iframe
// shares the page's main thread), so a new video waits until the search text has settled
const SEARCH_SETTLE_MS = 1000;

/** The video to preview and where the preview is on it. Preview times are set on the original video */
const getPreviewPlayback = (songPreview: SongPreview, playInstrumental: boolean) => {
  const instrumental = playInstrumental ? songPreview.instrumental : undefined;
  const originalStart = songPreview.previewStart ?? (songPreview.videoGap ?? 0) + 60;
  const originalEnd = songPreview.previewEnd ?? originalStart + PREVIEW_LENGTH;
  // Each bound is mapped on its own, as an instrumental with a different BPM stretches the preview too
  const toVideoTime = (time: number) => (instrumental ? toInstrumentalTime(songPreview, time) : time);

  return {
    videoId: instrumental?.video ?? songPreview.video,
    isInstrumental: !!instrumental,
    start: Math.max(0, toVideoTime(originalStart)),
    end: toVideoTime(originalEnd),
    fullSongStart: (instrumental ? instrumental.videoGap : songPreview.videoGap) ?? 0,
  };
};

/**
 * Plays the song's preview on a loop, then the whole song, keeping the player sized to the thumbnail.
 * Toggling vocals switches the video and carries on from the same moment of the song.
 */
export function useSongPreviewVideo(
  songPreview: SongPreview,
  thumbnailRef: RefObject<HTMLDivElement | null>,
  search: string,
) {
  const [showVideo, setShowVideo] = useState(false);
  const player = useRef<VideoPlayerRef | null>(null);
  const thumbnailSize = useRef<{ w: number; h: number } | null>(null);

  // The thumbnail is always the same DOM element, so one observer follows it through expand/collapse
  useEffect(() => {
    const el = thumbnailRef.current;
    if (!el) return;
    const applySize = (w: number, h: number) => {
      thumbnailSize.current = { w, h };
      player.current?.setSize(w, h);
    };
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      applySize(Math.round(w), Math.round(h));
    });
    observer.observe(el);
    const { width: w, height: h } = el.getBoundingClientRect();
    applySize(Math.round(w), Math.round(h));
    return () => observer.disconnect();
  }, [thumbnailRef]);

  const { playInstrumental } = usePlayInstrumental(songPreview);
  const playback = getPreviewPlayback(songPreview, playInstrumental);
  const songVolume = songPreview.manualVolume;
  // Debounced together, so a new song's video, timings and volume all apply at once
  const undebounced = useMemo(
    () =>
      [
        playback.videoId,
        playback.isInstrumental,
        playback.start,
        playback.end,
        playback.fullSongStart,
        songVolume,
        songPreview,
      ] as const,
    [
      playback.videoId,
      playback.isInstrumental,
      playback.start,
      playback.end,
      playback.fullSongStart,
      songVolume,
      songPreview,
    ],
  );
  const [videoId, isInstrumental, start, end, fullSongStart, volume, song] = useDebounce(undebounced, DEBOUNCE_MS);
  const songId = song.id;
  const isSearchSettling = useDebounce(search, SEARCH_SETTLE_MS) !== search;

  // What's playing now, so toggling vocals can resume the other video at the same point of the song
  const loaded = useRef<{ songId: string; videoId: string; isInstrumental: boolean } | null>(null);
  // Lives here, not in the player, so expanding or collapsing the preview doesn't reset it
  const previewPlays = useRef(0);
  const [playingFullSong, setPlayingFullSong] = useState(false);

  // Hide as soon as another song is picked; the PLAYING event reveals it once its video has loaded
  useLayoutEffect(() => {
    setShowVideo(false);
  }, [songPreview.id]);

  // What the effect below last acted on, so the end of a search pause loads only a video that changed
  const lastApplied = useRef<unknown[]>([]);
  useEffect(() => {
    const applied = [videoId, isInstrumental, start, end, songId, song];
    if (isSearchSettling || applied.every((value, i) => value === lastApplied.current[i])) return;
    lastApplied.current = applied;
    const previous = loaded.current;
    // The YouTube API may not have been ready for the first setSize; by the end of the debounce it is
    if (thumbnailSize.current) {
      player.current?.setSize(thumbnailSize.current.w, thumbnailSize.current.h);
    }
    const current = { songId, videoId, isInstrumental };
    loaded.current = current;

    const switchedVersion = previous?.songId === songId && previous.videoId !== videoId;
    if (switchedVersion) {
      setShowVideo(false);
      void player.current?.getCurrentTime().then((time) => {
        // Another song or version was picked while this one was still waiting for the player
        if (loaded.current !== current) return;
        const originalTime = previous.isInstrumental ? fromInstrumentalTime(song, time) : time;
        const startSeconds = Math.max(0, isInstrumental ? toInstrumentalTime(song, originalTime) : originalTime);
        const isInPreview = previewPlays.current < PREVIEW_PLAYS_BEFORE_FULL_SONG && startSeconds < end;
        player.current?.loadVideoById({ videoId, startSeconds, endSeconds: isInPreview ? end : undefined });
        player.current?.playVideo();
      });
      return;
    }

    previewPlays.current = 0;
    setPlayingFullSong(false);
    player.current?.loadVideoById({ videoId, startSeconds: start, endSeconds: end });
    player.current?.playVideo();
  }, [videoId, isInstrumental, start, end, songId, song, isSearchSettling]);

  const onStateChange = useCallback(
    (state: VideoState) => {
      if (state === VideoState.ENDED) {
        // Reload (rather than seekTo) so the endSeconds bound is re-armed for the next loop
        previewPlays.current++;
        if (previewPlays.current >= PREVIEW_PLAYS_BEFORE_FULL_SONG) {
          setPlayingFullSong(true);
          player.current?.loadVideoById({ videoId, startSeconds: fullSongStart });
        } else {
          player.current?.loadVideoById({ videoId, startSeconds: start, endSeconds: end });
        }
        player.current?.playVideo();
      } else if (state === VideoState.PLAYING) {
        setShowVideo(true);
      }
    },
    [videoId, start, end, fullSongStart],
  );

  return { player, showVideo, playingFullSong, videoId, previewStart: start, volume, onStateChange };
}

export type SongPreviewVideoState = ReturnType<typeof useSongPreviewVideo>;
