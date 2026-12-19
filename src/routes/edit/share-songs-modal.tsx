import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import posthog from 'posthog-js';
import { useState } from 'react';
import createPersistedState from 'use-persisted-state';

import { sendSongShare, sendSongUnshare } from '~/modules/song-sharing/client';
import SongDao from '~/modules/songs/songs-service';
import convertSongToTxt from '~/modules/songs/utils/convert-song-to-txt';
import storage from '~/modules/utils/storage';
import { signAdminEvent } from '~/routes/admin/admin-event-signature';
import { getAdminPassword, isAdminUser } from '~/routes/admin/admin-password';
import { putAdminCatalogChange } from '~/routes/admin/unverified-songs-admin-api';

interface Props {
  id?: string | null;
}

const SHARE_SONGS_KEY = 'share-songs';
// eslint-disable-next-line react-refresh/only-export-components
export const useShareSongs = createPersistedState<boolean | null>(SHARE_SONGS_KEY);

// Admin review always shares (ignores the preference) and rethrows, so a failed share doesn't clear the review entry
// eslint-disable-next-line react-refresh/only-export-components
export const shareSong = async (id: string, { admin = false } = {}) => {
  try {
    const isShareEnabled = admin || storage.getItem(SHARE_SONGS_KEY);

    if (!isShareEnabled) return;

    const songData = await SongDao.get(id);
    if (songData) {
      const song = convertSongToTxt(songData);
      const isBuiltIn = SongDao.isBuiltIn(id);
      // Sent to PostHog too until the song jobs read our own backend only
      posthog.capture('share-song', { song, isBuiltIn, ...(await signAdminEvent({ event: 'share-song', song })) });
      // An admin's share goes straight to the catalogue (as signed PostHog shares did), a player's waits for review
      if (admin || isAdminUser()) {
        await putAdminCatalogChange(getAdminPassword(), { songId: id, action: 'upsert', songTxt: song });
      } else {
        sendSongShare({ songId: id, songTxt: song, isBuiltIn });
      }
    }
  } catch (e) {
    console.error(e);
    posthog.captureException(e);
    if (admin) throw e;
  }
};

// `removeBuiltIn` makes the song import also delete the song from the built-in library (admin events only)
// eslint-disable-next-line react-refresh/only-export-components
export const unshareSong = async (songId: string, { removeBuiltIn = false, adminPassword = '' } = {}) => {
  const signature = await signAdminEvent({ event: 'unshare-song', songId, removeBuiltIn }, adminPassword || undefined);
  posthog.capture('unshare-song', { songId, ...(removeBuiltIn && { removeBuiltIn }), ...signature });
  if (removeBuiltIn) {
    // Admin removals must reach the song import, so a failure is thrown
    await putAdminCatalogChange(adminPassword || getAdminPassword(), { songId, action: 'remove' });
    return;
  }

  sendSongUnshare({ songId });
};

export default function ShareSongsModal(props: Props) {
  const [shareSongs, setShareSongs] = useShareSongs(null);
  const [open, setOpen] = useState(!!props.id && shareSongs === null);

  const handleClose = () => {
    setOpen(false);
  };

  const handleAgree = (agreed: boolean) => {
    setShareSongs(agreed);
    if (agreed && props.id) {
      shareSong(props.id);
    }
    handleClose();
  };

  return (
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth>
      <DialogTitle>Share songs?</DialogTitle>
      <DialogContent>
        <DialogContentText>
          <p>
            Can you share songs you add? This would help tremendously as I will be able to add it for everyone to play
            🥺
            <br />
            <br />
            Shared songs appear for other players with a couple of days of delay.
          </p>
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => handleAgree(false)} data-test="share-songs-disagree">
          Disagree
        </Button>
        <Button onClick={() => handleAgree(true)} autoFocus variant="contained" data-test="share-songs-agree">
          Agree
        </Button>
      </DialogActions>
    </Dialog>
  );
}
