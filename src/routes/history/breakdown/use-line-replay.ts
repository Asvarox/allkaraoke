import { RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';

import { VideoPlayerRef, VideoState } from '~/modules/elements/video-player';
import beatToMs from '~/modules/game-engine/game-state/helpers/beat-to-ms';
import { LineResult } from '~/modules/songs/stats/analyse-performance';
import getSongBeatLength, { BeatTiming } from '~/modules/songs/utils/get-song-beat-length';

/** How far before a line the replay starts, and how long it carries on past the last one */
const LEAD_IN_MS = 1000;
/** With skipping on, pauses longer than this are skipped, shorter ones play through with the video */
const LONG_BREAK_MS = 5000;
/** How long a pause plays before it's skipped, so the line's last word isn't cut off */
const PAUSE_TAIL_MS = 500;
/** The embed only sends its position every so often; it's checked this often to catch a new one */
const SYNC_INTERVAL_MS = 50;
/** How far the replay may be off the video before it's moved back in step */
const MAX_DRIFT_MS = 100;
/** A video that hasn't started by then is asked again, and the time after that the replay goes without it */
const VIDEO_START_TIMEOUT_MS = 1500;
/** A reading right after a seek can still report the time before it */
const SEEK_SETTLE_MS = 600;

interface Options {
  lines: LineResult[];
  /** Timing of the chart sung, whose beat 0 is `gap` ms into the video */
  song: BeatTiming & { gap: number };
  selectedIndex: number;
  onSelect: (index: number) => void;
  /** The song's video, which keeps the time when there is one, so the replay plays in sync with it */
  video: RefObject<VideoPlayerRef | null>;
  hasVideo: boolean;
  /** Seek past the song's long pauses rather than play through them */
  skipPauses: boolean;
}

/**
 * Plays the lines back in real time like a media player: it keeps its position while paused, and
 * moves the selection along as it goes. Like the game, a line shows from its section's start, and
 * nothing shows during a pause. With a video, the video is the clock: the replay shows whatever
 * moment the video is at.
 */
export function useLineReplay({ lines, song, selectedIndex, onSelect, video, hasVideo, skipPauses }: Options) {
  const beatToTime = (beat: number) => song.gap + beatToMs(beat, song);
  const timeToBeat = (time: number) => (time - song.gap) / getSongBeatLength(song);
  const lineLeadIn = (line: LineResult) => beatToTime(line.start) - LEAD_IN_MS;
  /** Where a line first shows: at its section's start, but never with less than the lead-in */
  const lineShown = (line: LineResult) => Math.min(beatToTime(line.section.start), lineLeadIn(line));
  const lastLine = lines.at(-1);
  const endTime = lastLine ? beatToTime(lastLine.end) + LEAD_IN_MS : 0;

  const [playing, setPlaying] = useState(false);
  // Video time at `at`, and whether it is moving from there (it isn't while the video buffers)
  // `detached` while the clock runs without a video that never started, whose readings it then ignores
  const anchor = useRef({
    time: lines[0] ? lineLeadIn(lines[0]) : 0,
    at: 0,
    running: false,
    seekedAt: 0,
    detached: false,
  });
  const [position, setPosition] = useState(() => anchor.current.time);
  // The last position the embed reported: until it sends a new one, it keeps returning this stale one
  const lastReading = useRef(-1);

  const now = () =>
    anchor.current.running ? anchor.current.time + performance.now() - anchor.current.at : anchor.current.time;

  const moveTo = (time: number) => {
    anchor.current = { ...anchor.current, time, at: performance.now(), seekedAt: performance.now() };
    setPosition(time);
    // A seek on a video that hasn't started would start it, so while paused it's left for `play`
    if (hasVideo && playing) video.current?.seekTo(Math.max(0, time) / 1000);
  };

  /** The line the game shows at the given time: the last whose section has started, or the first */
  const lineAt = (time: number) =>
    Math.max(
      0,
      lines.findLastIndex((line) => beatToTime(line.section.start) <= time),
    );

  // Another singer's track: the replay carries on where it is, at their line for that moment
  const track = lines[0]?.section;
  const reselect = useEffectEvent(() => onSelect(lineAt(now())));
  const shownTrack = useRef(track);
  useEffect(() => {
    if (shownTrack.current === track) return;
    shownTrack.current = track;
    reselect();
  }, [track]);

  const pause = () => {
    if (hasVideo) video.current?.pauseVideo();
    anchor.current = { ...anchor.current, time: now(), at: performance.now(), running: false };
    setPosition(anchor.current.time);
    setPlaying(false);
  };

  const play = () => {
    // Played to the end, it starts over, as a player does
    if (now() >= endTime && lines[0]) {
      onSelect(0);
      anchor.current.time = lineLeadIn(lines[0]);
    }
    // Without a video the clock runs on its own; with one, from when the video says it plays
    const running = !hasVideo || video.current?.getStatus() === VideoState.PLAYING;
    anchor.current = {
      ...anchor.current,
      at: performance.now(),
      seekedAt: performance.now(),
      running,
      detached: false,
    };
    if (hasVideo) {
      startedPlaying.current = running;
      video.current?.seekTo(Math.max(0, anchor.current.time) / 1000);
      video.current?.playVideo();
      setStarts((count) => count + 1);
    }
    setPosition(anchor.current.time);
    setPlaying(true);
  };

  // Bumped by every start, so the check below looks at the latest one only
  const [starts, setStarts] = useState(0);
  // Whether the video played since the latest start: buffering after that is no failure to start
  const startedPlaying = useRef(false);
  const ensureStarted = useEffectEvent((retry: boolean) => {
    if (!playing || anchor.current.running || startedPlaying.current) return;
    if (retry) {
      video.current?.seekTo(Math.max(0, anchor.current.time) / 1000);
      video.current?.playVideo();
    } else {
      anchor.current = { ...anchor.current, at: performance.now(), running: true, detached: true };
    }
  });
  useEffect(() => {
    if (!starts) return;
    const retry = setTimeout(() => ensureStarted(true), VIDEO_START_TIMEOUT_MS);
    const giveUp = setTimeout(() => ensureStarted(false), VIDEO_START_TIMEOUT_MS * 2);
    return () => {
      clearTimeout(retry);
      clearTimeout(giveUp);
    };
  }, [starts]);

  const onVideoState = (state: VideoState) => {
    if (!playing) return;
    if (state === VideoState.ENDED) return pause();
    const running = state === VideoState.PLAYING;
    if (running) startedPlaying.current = true;
    if (anchor.current.detached) {
      // The video starting late takes the clock back; until then it carries on without it
      if (running) anchor.current = { ...anchor.current, detached: false, seekedAt: performance.now() };
      return;
    }
    if (running !== anchor.current.running)
      anchor.current = { ...anchor.current, time: now(), at: performance.now(), running };
  };

  /** Returns false once the replay has run past the last line */
  const tick = useEffectEvent(() => {
    const time = now();
    const line = lines[selectedIndex];
    const following = lines[selectedIndex + 1];

    if (time >= endTime) {
      pause();
      return false;
    }
    if (following && time >= beatToTime(following.section.start)) {
      onSelect(selectedIndex + 1);
    } else if (skipPauses && line) {
      // A pause before the coming line: the one after the selected line, or the one before the first
      const before = time < lineShown(line);
      const coming = before ? line : time > beatToTime(line.end) ? following : undefined;
      const pausedFor = before ? Infinity : time - beatToTime(line.end);
      if (coming && pausedFor > PAUSE_TAIL_MS && lineShown(coming) - time > LONG_BREAK_MS) {
        moveTo(lineShown(coming));
      }
    }
    setPosition(now());
    return true;
  });

  const sync = useEffectEvent(async () => {
    const player = video.current;
    if (
      !player ||
      !anchor.current.running ||
      anchor.current.detached ||
      performance.now() - anchor.current.seekedAt < SEEK_SETTLE_MS
    )
      return;
    const seconds = await player.getCurrentTime();
    if (seconds === lastReading.current) return;
    lastReading.current = seconds;
    if (performance.now() - anchor.current.seekedAt < SEEK_SETTLE_MS) return;
    // A fresh reading is where the video is now, give or take a message's trip from the embed
    if (Math.abs(seconds * 1000 - now()) > MAX_DRIFT_MS) {
      anchor.current = { ...anchor.current, time: seconds * 1000, at: performance.now() };
      // `tick` only moves the selection forward, so a correction back across a line is caught here
      const index = lineAt(seconds * 1000);
      if (index < selectedIndex) onSelect(index);
    }
  });

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const loop = () => {
      if (tick()) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const interval = hasVideo ? setInterval(sync, SYNC_INTERVAL_MS) : undefined;
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(interval);
    };
  }, [playing, hasVideo]);

  const line = lines[selectedIndex];
  const playBeat = timeToBeat(position);
  return {
    playing,
    /** Video time the replay is at, in ms */
    position,
    /** Video time the replay ends at, in ms */
    endTime,
    playBeat,
    /** In a pause around the selected line, where the game shows nothing */
    inPause:
      playing &&
      !!line &&
      ((!!lines[selectedIndex + 1] && playBeat > line.end) || (selectedIndex === 0 && position < lineShown(line))),
    toggle: () => (playing ? pause() : play()),
    pause,
    /** Goes to a line's lead-in, and keeps playing from there if playing */
    selectLine: (index: number) => {
      const target = lines[index];
      if (!target) return;
      onSelect(index);
      moveTo(lineLeadIn(target));
    },
    /** Goes to a video time, selecting the line showing then */
    seekTime: (time: number) => {
      const clamped = Math.max(0, Math.min(endTime, time));
      onSelect(lineAt(clamped));
      moveTo(clamped);
    },
    onVideoState,
  };
}
