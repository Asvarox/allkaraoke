import { RefObject } from 'react';
import { useMeasure } from 'react-use';

import VideoPlayer, { VideoPlayerRef, VideoState } from '~/modules/elements/video-player';
import { cn } from '~/utils/cn';

interface Props {
  video: string;
  player: RefObject<VideoPlayerRef | null>;
  onStateChange: (state: VideoState) => void;
  onClick: () => void;
  className?: string;
}

/** The song's video beside the replay, driven by it alone: the embed's own controls stay out of reach */
export function ReplayVideo({ video, player, onStateChange, onClick, className }: Props) {
  // The embed takes its size in pixels, so it follows the box the layout gives it
  const [box, { width, height }] = useMeasure<HTMLDivElement>();

  return (
    <div ref={box} className={cn('relative overflow-hidden rounded-md bg-black', className)} data-test="replay-video">
      {width > 0 && height > 0 && (
        <VideoPlayer
          ref={player}
          video={video}
          width={width}
          height={height}
          autoplay={false}
          idle
          disablekb
          onStateChange={onStateChange}
        />
      )}
      {/* Takes the clicks a YouTube embed would act on itself, out of step with the replay */}
      <button
        type="button"
        aria-label="Play or pause the replay"
        onClick={onClick}
        className="absolute inset-0 cursor-pointer"
      />
    </div>
  );
}
