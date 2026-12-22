import { Box } from '@mui/material';

import { Song } from '~/interfaces';
import { AutoAlignProps } from '~/routes/convert/steps/sync-lyrics-to-video/components/auto-align-notice';
import EditSong from '~/routes/convert/steps/sync-lyrics-to-video/edit-song';

interface Props extends AutoAlignProps {
  onChange: (data: Song) => void;
  data?: Song;
  visible: boolean;
  autoplayFirstSection?: boolean;
}

export default function SyncLyricsToVideo(props: Props) {
  return (
    <Box data-test="sync-lyrics">
      {props.data && props.data.video.length < 15 && !!props.data.tracks?.[0]?.sections?.length && (
        <EditSong
          song={props.data}
          onUpdate={props.onChange}
          visible={props.visible}
          autoplayFirstSection={props.autoplayFirstSection}
          autoAlign={props.autoAlign}
          isAutoAlignReverted={props.isAutoAlignReverted}
          onAutoAlignRevertedChange={props.onAutoAlignRevertedChange}
        />
      )}
    </Box>
  );
}
