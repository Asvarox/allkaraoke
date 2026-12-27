import { useState } from 'react';

import { Song } from '~/interfaces';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import { SongVersion } from '~/modules/songs/song-version';
import { SongAutoAlignment } from '~/modules/songs/unverified-songs/types';
import { LazyConvert } from '~/routes/convert/convert';

import AutoAlignNotice from './auto-align-notice';
import { persistAdminReviewSong, saveAdminReviewSongInBackground } from './background-song-save';
import { armVerificationAutoplay, useVerificationAutoplay } from './verification-autoplay';
import { VerifiedSongsCounter } from './verified-songs-counter-badge';

interface Props {
  song: Song;
  reviewKey: string;
  /** An unverified song, otherwise it's a library song that players reported */
  sharedSongId?: string;
  /** Set when the reports are about the instrumental video */
  reportedVersion?: SongVersion;
  /** Set when the auto-align job checked this unverified song */
  autoAlign?: SongAutoAlignment;
  isProcessingQueue: boolean;
  getNextQueueUrl: () => Promise<string>;
}

/** The song editor on an entry of the admin review queue */
export function AdminReviewEditor({
  song,
  reviewKey,
  sharedSongId,
  reportedVersion,
  autoAlign,
  isProcessingQueue,
  getNextQueueUrl,
}: Props) {
  const navigate = useSmoothNavigate();
  const [isAutoAlignReverted, setIsAutoAlignReverted] = useState(false);
  const autoplayFirstSection = useVerificationAutoplay(isProcessingQueue);

  const save = async (savedSong: Song) => {
    const target = {
      key: reviewKey,
      sharedSongId,
      version: reportedVersion,
      autoAlignReview: { openedSong: song, isReverted: isAutoAlignReverted },
    };

    if (isProcessingQueue) {
      // Save in the background so the next song can be processed right away.
      void saveAdminReviewSongInBackground(target, savedSong);
      armVerificationAutoplay();
      navigate(await getNextQueueUrl());
      return;
    }

    await persistAdminReviewSong(target, savedSong);
    navigate('admin/');
  };

  return (
    <LazyConvert
      song={song}
      onSave={save}
      // Unverified songs aren't in the catalogue, so a match there is a real duplicate
      isInCatalogue={!sharedSongId}
      // Admins processing unverified songs shouldn't be blocked on researching the tempo
      requireRealBpm={!sharedSongId}
      canEditInstrumental
      initialVersion={reportedVersion}
      autoplayFirstSection={autoplayFirstSection}
      footer={<VerifiedSongsCounter />}
      renderSyncNotice={(setTiming) =>
        autoAlign?.aligned && (
          <AutoAlignNotice
            autoAlign={autoAlign}
            isReverted={isAutoAlignReverted}
            onRevertedChange={(isReverted) => {
              setTiming(isReverted ? autoAlign.submitted : autoAlign.aligned!);
              setIsAutoAlignReverted(isReverted);
            }}
          />
        )
      }
    />
  );
}
