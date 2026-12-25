import { PropsWithChildren } from 'react';

import Typography from '~/modules/elements/akui/primitives/typography';
import { WrappedSong } from '~/routes/wrapped/stats/compute-wrapped';

/** A song with its video's still, and what is said about it next to that */
export function SongPanel({ song, children }: PropsWithChildren<{ song: WrappedSong }>) {
  return (
    <div className="flex w-full flex-col items-center justify-center gap-4 md:flex-row lg:gap-6">
      <img
        src={`https://i3.ytimg.com/vi/${song.video}/hqdefault.jpg`}
        alt=""
        className="aspect-video w-48 shrink-0 rounded-xl border border-white/10 object-cover md:w-72 lg:w-80"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1 max-md:items-center max-md:text-center">
        <Typography as="p" className="text-shadow-legible text-2xl leading-tight font-bold text-balance">
          {song.title}
        </Typography>
        <Typography as="p" className="text-md opacity-80">
          {song.artist}
        </Typography>
        {children}
      </div>
    </div>
  );
}
