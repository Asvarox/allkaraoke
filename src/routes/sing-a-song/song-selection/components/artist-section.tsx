import { Chip } from '~/modules/elements/akui/chip';
import { ArtistSection } from '~/routes/sing-a-song/song-selection/hooks/artist-sections';
import { cn } from '~/utils/cn';

/** A line under an artist section, where songs that aren't in one follow it */
export function SectionSeparator() {
  return (
    <div className="flex h-(--section-separator-height) w-full items-center" aria-hidden="true">
      <div className="h-0.5 w-full rounded-full bg-linear-to-r from-transparent via-white/60 to-transparent" />
    </div>
  );
}

const panelParts = {
  top: 'rounded-t-3xl border-t',
  middle: '',
  bottom: 'rounded-b-3xl border-b',
};

/**
 * The section's backdrop, drawn piece by piece in each of its virtualized rows. A piece reaches over the
 * gap under its row, so together they read as one panel
 */
export function ArtistSectionPanel({ part }: { part: keyof typeof panelParts }) {
  const outset = 'calc(var(--song-list-gap) / 2)';
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute -z-10 border-x border-white/15 bg-slate-950/40', panelParts[part])}
      style={{
        left: `calc(var(--song-list-padding-left) - ${outset})`,
        right: `calc(var(--song-list-padding-right) - ${outset})`,
        top: 0,
        // Each piece reaches the next one: rows are followed by a gap, the header by its own gap
        bottom:
          part === 'top'
            ? 'calc(-1 * var(--artist-header-gap))'
            : part === 'middle'
              ? 'calc(-1 * var(--song-list-gap))'
              : `calc(-1 * ${outset})`,
      }}
    />
  );
}

interface HeaderProps {
  section: ArtistSection;
}

export function ArtistSectionHeader({ section }: HeaderProps) {
  return (
    <div
      className="flex h-(--artist-header-height) w-full items-center gap-3 pt-2 pl-[7px]"
      data-artist-section={section.artist}>
      <span className="typography truncate text-2xl font-bold">{section.artist}</span>
      <Chip variant="zinc" className="normal-case">
        {section.catalogCount} songs in catalog
      </Chip>
    </div>
  );
}

interface TileProps {
  section: ArtistSection;
  tileId: string;
  focused: boolean;
  onClick: () => void;
}

export function ArtistMoreTile({ section, tileId, focused, onClick }: TileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-song-id={tileId}
      data-test={`artist-more-${section.artist}`}
      data-focused={focused}
      className={cn(
        'typography relative flex flex-none cursor-pointer rounded-2xl bg-black/30 p-1.5 transition-all duration-300',
        focused
          ? 'border-active shadow-active/35 border-2 shadow-[0_0_24px] md:scale-[1.075]'
          : 'border border-white/10 hover:border-white/20',
      )}
      style={{
        flexBasis: 'var(--song-entry-width)',
        width: 'var(--song-entry-width)',
        height: 'var(--song-entry-height)',
      }}>
      {/* Inset like a song card's thumbnail, but over the whole card */}
      <div className="relative isolate flex flex-1 items-center justify-center overflow-hidden rounded-xl">
        {/* Slanted stripes of thumbnails: the strip is skewed, each picture skewed back and zoomed past the
            letterbox bars YouTube's hqdefault pictures have */}
        <div className="absolute inset-y-0 -right-1/3 -left-1/3 flex -skew-x-[20deg] gap-1 bg-black" aria-hidden="true">
          {section.previewSongs.map((song) => (
            <div key={song.id} className="relative flex-1 overflow-hidden">
              <div
                className="absolute -inset-x-full inset-y-0 skew-x-[20deg] bg-[#2b2b2b] bg-size-[auto_134%] bg-center bg-no-repeat"
                style={{ backgroundImage: `url('https://i3.ytimg.com/vi/${song.video}/hqdefault.jpg')` }}
              />
            </div>
          ))}
        </div>
        <div className="relative flex flex-col items-center gap-1 rounded-2xl bg-black/70 px-5 py-3 text-center">
          <span className="text-2xl font-bold">
            {section.hiddenCount} more by {section.artist}
          </span>
          <span className="text-lg text-white/75">Expand group</span>
        </div>
      </div>
    </button>
  );
}
