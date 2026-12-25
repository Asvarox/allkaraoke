import { IconButton, Paper } from '@mui/material';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { Helmet } from 'react-helmet';
import useSWR from 'swr';
import { Link } from 'wouter';

import { Icon } from '~/modules/elements/akui/icon';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import useQueryParam from '~/modules/hooks/use-query-param';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import useSong from '~/modules/songs/hooks/use-song';
import useSongIndex from '~/modules/songs/hooks/use-song-index';
import { getSongVersionKey } from '~/modules/songs/song-version';
import SongDao from '~/modules/songs/songs-service';
import { getAdminPassword, isAdminUser } from '~/routes/admin/admin-password';
import { AdminReviewEditor } from '~/routes/admin/admin-review-editor';
import { isAlignedVersion, trackAutoAlignedSongDeleted } from '~/routes/admin/auto-align-review';
import { BackgroundSavesIndicator } from '~/routes/admin/background-saves-indicator';
import { REMOVE_REPORTED_SONG_CONFIRMATION, removeAdminReportedSong } from '~/routes/admin/background-song-save';
import { ReviewReasonTags } from '~/routes/admin/review-reason-tags';
import {
  getNextAdminReviewSongProcessingUrl,
  parseAdminReviewQueue,
} from '~/routes/admin/unverified-song-processing-queue';
import {
  ADMIN_REVIEW_SONGS_SWR_KEY,
  AdminReviewSong,
  deleteAdminSongQualityFlag,
  deleteAdminUnverifiedSong,
  describeDurationShift,
  listAdminReviewSongs,
} from '~/routes/admin/unverified-songs-admin-api';
import { LazyConvert } from '~/routes/convert/convert';
import { unshareSong, useShareSongs } from '~/routes/edit/share-songs-modal';

dayjs.extend(relativeTime);

export default function Edit() {
  const { data } = useSongIndex(true);
  const [shareSongs] = useShareSongs(null);
  const songId = useQueryParam('song');
  const sharedSongId = useQueryParam('externalSong');
  const isAdminEdit = useQueryParam('admin') === 'true';
  // Reports of the instrumental video are a separate review entry
  const adminReportedVersion = useQueryParam('version') === 'instrumental' ? 'instrumental' : undefined;
  const adminProcessingQueue = parseAdminReviewQueue(useQueryParam('processQueue'));
  const isAdminProcessingQueue = !!adminProcessingQueue;
  const navigate = useSmoothNavigate();
  useBackgroundMusic(false);
  const song = useSong(songId ?? '', {
    sourceType: sharedSongId ? 'unverified' : 'library',
    sharedSongId: sharedSongId ?? undefined,
  });

  const adminUnverifiedSongId = isAdminEdit && sharedSongId ? sharedSongId : undefined;
  const adminReportedSongId = isAdminEdit && !sharedSongId && songId ? songId : undefined;
  const adminReviewKey =
    adminUnverifiedSongId ?? (adminReportedSongId && getSongVersionKey(adminReportedSongId, adminReportedVersion));
  const { data: adminReviewSongs } = useSWR(
    adminReviewKey ? ([ADMIN_REVIEW_SONGS_SWR_KEY, getAdminPassword()] as const) : null,
    ([, password]) => listAdminReviewSongs(password),
    { keepPreviousData: true },
  );
  const adminReviewSong = adminReviewSongs?.find((reviewSong) => reviewSong.key === adminReviewKey);

  if (!song.data) return <>Loading</>;

  // The list refreshes while the song stays as it was opened, so it may tell of an alignment that isn't in the editor
  const listedAutoAlign = adminReviewSong?.autoAlign;
  const autoAlign = listedAutoAlign && isAlignedVersion(listedAutoAlign, song.data) ? listedAutoAlign : undefined;

  const returnLink = adminReviewKey ? 'admin/' : 'edit/list/';
  const returnLinkLabel = adminReviewKey ? 'Return to the unverified songs list' : 'Return to the song list';

  const getAdminProcessingQueueRedirect = async (password: string, loadedSongs?: AdminReviewSong[]) => {
    const songs = loadedSongs ?? (await listAdminReviewSongs(password));

    return getNextAdminReviewSongProcessingUrl(songs, adminProcessingQueue!, adminReviewKey!);
  };

  const dismissAdminReports = async () => {
    if (!adminReportedSongId) return;
    const target = adminReportedVersion ? "this song's instrumental" : 'this song';
    if (!global.confirm(`Dismiss the player reports for ${target} without changing it?`)) return;

    try {
      const password = getAdminPassword();
      await deleteAdminSongQualityFlag(password, adminReportedSongId, adminReportedVersion);
      navigate(isAdminProcessingQueue ? await getAdminProcessingQueueRedirect(password) : 'admin/');
    } catch (error) {
      global.alert(error instanceof Error ? error.message : 'Failed to dismiss the reports');
    }
  };

  const removeReportedSong = async () => {
    if (!adminReportedSongId) return;
    if (!global.confirm(REMOVE_REPORTED_SONG_CONFIRMATION)) return;

    try {
      await removeAdminReportedSong(adminReportedSongId);
      navigate(isAdminProcessingQueue ? await getAdminProcessingQueueRedirect(getAdminPassword()) : 'admin/');
    } catch (error) {
      global.alert(error instanceof Error ? error.message : 'Failed to remove the song');
    }
  };

  const deleteAdminSong = async () => {
    if (!adminUnverifiedSongId) return;
    const proceed = global.confirm('Remove this unverified song from Cloudflare KV?');

    if (!proceed) return;

    try {
      const password = getAdminPassword();
      const deletedAutoAlign = await deleteAdminUnverifiedSong(password, adminUnverifiedSongId);
      if (adminReviewSong) trackAutoAlignedSongDeleted(adminReviewSong, deletedAutoAlign);

      if (isAdminProcessingQueue) {
        const nextUrl = await getAdminProcessingQueueRedirect(password);
        navigate(nextUrl);
        return;
      }

      navigate('admin/');
    } catch (error) {
      global.alert(error instanceof Error ? error.message : 'Failed to delete unverified song');
    }
  };

  return (
    <Paper elevation={2} sx={{ minHeight: '100vh', maxWidth: '1260px', margin: '0 auto' }} className="pt-4 md:pt-8">
      <Helmet>
        <title>Edit Song | AllKaraoke.Party - Free Online Karaoke Party Game</title>
      </Helmet>
      {adminReviewKey && <BackgroundSavesIndicator />}
      <div className="flex items-center justify-between gap-1 px-2 text-[14px]">
        <Link to={returnLink} asChild>
          <a>{returnLinkLabel}</a>
        </Link>
        <span data-test="edit-song-heading">
          <b>
            {song.data.artist} - {song.data.title}
          </b>
          {adminUnverifiedSongId && (
            <IconButton
              title="Delete unverified song"
              aria-label="Delete unverified song"
              onClick={() => void deleteAdminSong()}
              data-test="delete-admin-unverified-song">
              <Icon icon="ic:baseline-delete" />
            </IconButton>
          )}
          {adminReportedSongId && (
            <IconButton
              title="Dismiss player reports"
              aria-label="Dismiss player reports"
              onClick={() => void dismissAdminReports()}
              data-test="dismiss-admin-song-reports">
              <Icon icon="ic:baseline-check" />
            </IconButton>
          )}
          {adminReportedSongId && (
            <IconButton
              title="Remove the song from the library"
              aria-label="Remove the song from the library"
              onClick={() => void removeReportedSong()}
              data-test="remove-admin-reported-song">
              <Icon icon="ic:baseline-delete" />
            </IconButton>
          )}
          {!adminReviewKey && song.data.local && (
            <IconButton
              title="Delete the song"
              onClick={async () => {
                const proceed = global.confirm(`Are you sure you want to delete this song?`);

                if (proceed) {
                  await SongDao.deleteSong(song.data!.id);

                  if (shareSongs && data.some((songInIndex) => songInIndex.id === song.data!.id)) {
                    void unshareSong(song.data!.id);
                  }
                }
              }}
              data-test="delete-song">
              <Icon icon="ic:baseline-delete" />
            </IconButton>
          )}
        </span>
        <abbr title={song.data.lastUpdate}>
          Updated: <b>{song.data.lastUpdate ? dayjs(song.data.lastUpdate).fromNow() : '-'}</b>
        </abbr>
      </div>
      {adminReviewSong && (
        <div className="flex items-center gap-2 px-2 pt-2 text-[14px]" data-test="admin-review-song-reasons">
          <span>In the review queue because:</span>
          <ReviewReasonTags song={{ ...adminReviewSong, autoAlign }} />
          {adminReviewSong.durationShift && (
            <span className="text-white/70">{describeDurationShift(adminReviewSong.durationShift)}</span>
          )}
        </div>
      )}
      {adminReviewKey ? (
        <AdminReviewEditor
          key={adminReviewKey}
          song={song.data}
          reviewKey={adminReviewKey}
          sharedSongId={adminUnverifiedSongId}
          reportedVersion={adminReportedVersion}
          autoAlign={autoAlign}
          isProcessingQueue={isAdminProcessingQueue}
          // The list loaded with the page lets a save go on to the next song without waiting for a request
          getNextQueueUrl={() => getAdminProcessingQueueRedirect(getAdminPassword(), adminReviewSongs)}
        />
      ) : (
        <LazyConvert
          key={song.data.id}
          song={song.data}
          canEditInstrumental={isAdminUser()}
          initialVersion={adminReportedVersion}
        />
      )}
    </Paper>
  );
}
