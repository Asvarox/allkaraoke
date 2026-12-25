import { Box } from '@mui/material';

import { Song } from '~/interfaces';
import EditSong, { SyncOptions } from '~/routes/convert/steps/sync-lyrics-to-video/edit-song';

interface Props extends SyncOptions {
  onChange: (data: Song) => void;
  data?: Song;
  visible: boolean;
}

export default function SyncLyricsToVideo({ onChange, data, visible, ...syncOptions }: Props) {
  return (
    <Box data-test="sync-lyrics">
      {data && data.video.length < 15 && !!data.tracks?.[0]?.sections?.length && (
        <EditSong song={data} onUpdate={onChange} visible={visible} {...syncOptions} />
      )}
    </Box>
  );
}
