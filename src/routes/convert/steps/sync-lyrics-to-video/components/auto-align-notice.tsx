import { SongAutoAlignment } from '~/modules/songs/unverified-songs/types';
import { describeAutoAlignment } from '~/routes/admin/auto-align-review';

export interface AutoAlignProps {
  /** Set when the auto-align job checked the song */
  autoAlign?: SongAutoAlignment;
  isAutoAlignReverted?: boolean;
  onAutoAlignRevertedChange?: (reverted: boolean) => void;
}

interface Props {
  autoAlign: SongAutoAlignment;
  isReverted?: boolean;
  onRevertedChange: (reverted: boolean) => void;
}

/** Says the song was synced automatically and switches between that and the submitted timing */
export default function AutoAlignNotice({ autoAlign, isReverted = false, onRevertedChange }: Props) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded border border-violet-300 bg-violet-50 px-3 py-2 text-sm text-violet-950"
      data-test="auto-align-notice"
      data-reverted={isReverted}>
      <span>
        {isReverted ? (
          <>Using the submitted timing. The automatic sync had the {describeAutoAlignment(autoAlign)}.</>
        ) : (
          <>
            <strong>Synced to the video automatically:</strong> {describeAutoAlignment(autoAlign)}. Check it before
            saving.
          </>
        )}
      </span>
      <button
        type="button"
        className="cursor-pointer rounded border border-violet-700 bg-white px-3 py-1 font-semibold text-violet-800 hover:bg-violet-100"
        data-test="auto-align-revert"
        onClick={() => onRevertedChange(!isReverted)}>
        {isReverted ? 'Use the automatic timing' : 'Revert to the submitted timing'}
      </button>
    </div>
  );
}
