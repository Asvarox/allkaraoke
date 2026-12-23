import { ComponentProps } from 'react';

import { Chip } from '~/modules/elements/akui/chip';

import { describeAutoAlignment } from './auto-align-review';
import { AdminReviewReason, AdminReviewSong, describeDurationShift } from './unverified-songs-admin-api';

const reasonLabels: Record<AdminReviewReason, string> = {
  unverified: 'Unverified',
  'not-in-sync': 'Not in sync',
  'too-loud': 'Too loud',
  'too-quiet': 'Too quiet',
  'duration-shift': 'Duration shift',
  'missing-video': 'Missing video',
};

const reasonVariants: Record<AdminReviewReason, ComponentProps<typeof Chip>['variant']> = {
  unverified: 'info',
  'not-in-sync': 'danger',
  'too-loud': 'warning',
  'too-quiet': 'warning',
  'duration-shift': 'danger',
  'missing-video': 'danger',
};

interface Props {
  song: Pick<AdminReviewSong, 'reasons' | 'reportCounts' | 'players' | 'durationShift' | 'version' | 'autoAlign'>;
}

export function ReviewReasonTags({ song }: Props) {
  return (
    <span className="inline-flex flex-wrap gap-1" data-test="admin-review-reasons">
      {song.version === 'instrumental' && (
        <Chip
          variant="violet"
          data-test="admin-review-instrumental"
          title="Reported on the instrumental video - fix it in the instrumental version">
          Instrumental
        </Chip>
      )}
      {song.reasons.map((reason) => {
        const reportCount = reason === 'unverified' ? undefined : song.reportCounts?.[reason];
        const title =
          reason === 'duration-shift' && song.durationShift
            ? describeDurationShift(song.durationShift)
            : reason === 'missing-video'
              ? 'The YouTube video is gone or unavailable - pick a new one'
              : reportCount
                ? `${reportCount} of ${song.players || '?'} players reported it since the last update`
                : undefined;

        return (
          <Chip
            key={reason}
            variant={reasonVariants[reason]}
            data-test="admin-review-reason"
            data-reason={reason}
            title={title}>
            {reasonLabels[reason]}
            {reportCount ? ` (${reportCount})` : ''}
          </Chip>
        );
      })}
      {song.autoAlign?.aligned && (
        <Chip
          variant="violet"
          data-test="admin-review-auto-aligned"
          title={`Synced to the video automatically: ${describeAutoAlignment(song.autoAlign)}`}>
          Auto-aligned
        </Chip>
      )}
    </span>
  );
}
