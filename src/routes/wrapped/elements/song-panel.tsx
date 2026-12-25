import { PropsWithChildren } from 'react';

import Typography from '~/modules/elements/akui/primitives/typography';
import { WrappedSong } from '~/routes/wrapped/stats/compute-wrapped';
import { cn } from '~/utils/cn';

import { Card } from './cards';
import fitFontSize from './fit-font-size';
import { fluidText } from './fluid-text';

/** A song with its video's still, and what is said about it next to that */
export function SongPanel({ song, children }: PropsWithChildren<{ song: WrappedSong }>) {
  return (
    <div className="[container-type:size] min-h-36 w-full flex-1">
      <div className="grid h-full gap-3 lg:gap-4 landscape:grid-cols-2 portrait:[@container(min-height:14.5rem)]:grid-rows-[minmax(0,1fr)_minmax(9.5rem,1fr)]">
        {/* Makes way for the text where there isn't the height for both */}
        <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black portrait:[@container(max-height:14.49rem)]:hidden">
          {/* Covers the panel as a 16:9 picture, which cuts off the letterbox bars of YouTube's hqdefault */}
          <img
            src={`https://i3.ytimg.com/vi/${song.video}/hqdefault.jpg`}
            alt=""
            className="absolute top-1/2 left-1/2 aspect-video h-auto min-h-full w-auto max-w-none min-w-full -translate-1/2 object-cover"
          />
        </div>
        <Card className="text-center">
          <Typography
            as="p"
            title={song.title}
            className="line-clamp-3 leading-[1.1] font-bold text-balance"
            style={{ fontSize: fitFontSize(song.title, { height: '32cqh', minLength: 10 }) }}>
            {song.title}
          </Typography>
          <Typography as="p" className={cn('w-full truncate opacity-80', fluidText.body)}>
            {song.artist}
          </Typography>
          {children}
        </Card>
      </div>
    </div>
  );
}
