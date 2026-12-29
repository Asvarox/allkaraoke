import { RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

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
  // Some songs only have an end, set before the default start; the catalog's preview lyrics ignore it the same way
  const previewEnd = songPreview.previewEnd ?? 0;
  const originalEnd = previewEnd > originalStart ? previewEnd : originalStart + PREVIEW_LENGTH;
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
 * True until the search text has stayed unchanged for a while. Changes are counted rather than values
 * compared, so typing back to an earlier text restarts the wait instead of ending it
 */
export function useIsSearchSettling(search: string) {
  const [lastSearch, setLastSearch] = useState(search);
  const [changes, setChanges] = useState(0);
  if (lastSearch !== search) {
    setLastSearch(search);
    setChanges((current) => current + 1);
  }
  return useDebounce(changes, SEARCH_SETTLE_MS) !== changes;
}

/**
 * Plays the song's preview on a loop, then the whole song, keeping the player sized to the thumbnail.
 * Toggling vocals switches the video and carries on from the same moment of the song.
 */
export function useSongPreviewVideo(
  songPreview: SongPreview,
  thumbnailRef: RefObject<HTMLDivElement | null>,
  isSearchSettling: boolean,
  /** While focus is on something without a song, the video is hidden and stopped, but its player stays */
  isPaused = false,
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
        isPaused,
      ] as const,
    [
      playback.videoId,
      playback.isInstrumental,
      playback.start,
      playback.end,
      playback.fullSongStart,
      songVolume,
      songPreview,
      isPaused,
    ],
  );
  const [videoId, isInstrumental, start, end, fullSongStart, volume, song, isStopped] = useDebounce(
    undebounced,
    DEBOUNCE_MS,
  );
  const songId = song.id;

  // What's playing now, so toggling vocals can resume the other video at the same point of the song
  const loaded = useRef<{ songId: string; videoId: string; isInstrumental: boolean } | null>(null);
  // Lives here, not in the player, so expanding or collapsing the preview doesn't reset it
  const previewPlays = useRef(0);
  const [playingFullSong, setPlayingFullSong] = useState(false);

  // What the effect below last loaded. The loop replays it, so a result still waiting for the search to settle
  // isn't loaded early, and the end of a search pause reloads only a video that changed
  const applied = useRef<{
    videoId: string;
    isInstrumental: boolean;
    start: number;
    end: number;
    fullSongStart: number;
    song: SongPreview;
  } | null>(null);
  const isPlaying = useRef(false);
  const visibleSongId = isPaused ? null : songPreview.id;
  const focusedSongId = useRef(visibleSongId);

  // Hide as soon as another song is picked; the PLAYING event reveals it once its video has loaded.
  // Coming back to the song that is still playing (e.g. while a search settles) shows it again
  useLayoutEffect(() => {
    focusedSongId.current = visibleSongId;
    setShowVideo(applied.current?.song.id === visibleSongId && isPlaying.current);
  }, [visibleSongId]);

  useEffect(() => {
    if (isStopped) {
      // Forgotten, so coming back to the same song loads its preview again
      applied.current = null;
      player.current?.pauseVideo();
      return;
    }
    const last = applied.current;
    const unchanged =
      last?.videoId === videoId &&
      last.isInstrumental === isInstrumental &&
      last.start === start &&
      last.end === end &&
      last.song === song;
    if (isSearchSettling || unchanged) return;
    applied.current = { videoId, isInstrumental, start, end, fullSongStart, song };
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
        setPlayingFullSong(!isInPreview);
        player.current?.loadVideoById({ videoId, startSeconds, endSeconds: isInPreview ? end : undefined });
        player.current?.playVideo();
      });
      return;
    }

    previewPlays.current = 0;
    setPlayingFullSong(false);
    player.current?.loadVideoById({ videoId, startSeconds: start, endSeconds: end });
    player.current?.playVideo();
  }, [videoId, isInstrumental, start, end, fullSongStart, songId, song, isSearchSettling, isStopped]);

  const onStateChange = (state: VideoState) => {
    isPlaying.current = state === VideoState.PLAYING;
    const playback = applied.current;
    if (!playback) return;
    if (state === VideoState.ENDED) {
      // Reload (rather than seekTo) so the endSeconds bound is re-armed for the next loop
      previewPlays.current++;
      if (previewPlays.current >= PREVIEW_PLAYS_BEFORE_FULL_SONG) {
        setPlayingFullSong(true);
        player.current?.loadVideoById({ videoId: playback.videoId, startSeconds: playback.fullSongStart });
      } else {
        player.current?.loadVideoById({
          videoId: playback.videoId,
          startSeconds: playback.start,
          endSeconds: playback.end,
        });
      }
      player.current?.playVideo();
    } else if (state === VideoState.PLAYING && playback.song.id === focusedSongId.current) {
      setShowVideo(true);
    }
  };

  return { player, showVideo, playingFullSong, videoId, previewStart: start, volume, onStateChange };
}

export type SongPreviewVideoState = ReturnType<typeof useSongPreviewVideo>;
