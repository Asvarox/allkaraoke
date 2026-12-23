import { Box, IconButton, TextField, Tooltip } from '@mui/material';
import { Dispatch, SetStateAction } from 'react';
import YouTube, { YouTubeProps } from 'react-youtube';

import { Icon } from '~/modules/elements/akui/icon';
import { getVideoId } from '~/modules/songs/utils/convert-txt-to-song';
import { isAdminUser } from '~/routes/admin/admin-password';
import { inputAction } from '~/routes/convert/elements';

export interface AuthorAndVidEntity {
  author: string;
  authorUrl: string;
  video: string;
  /** Optional instrumental version, in sync with the original recording */
  instrumentalVideo: string;
}

// Without it the iframe gets fixed 640x390 size and overflows narrow screens
const playerOpts: YouTubeProps['opts'] = { width: '100%', height: '100%' };

/** What song sites can provide when importing; they never have an instrumental */
export type ImportedAuthorAndVid = Omit<AuthorAndVidEntity, 'instrumentalVideo'>;

interface Props {
  onChange: Dispatch<SetStateAction<AuthorAndVidEntity>>;
  data: AuthorAndVidEntity;
  songTitle?: string;
  songArtist?: string;
}

export default function AuthorAndVideo(props: Props) {
  const searchForVideo = () => {
    global.open(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(props?.songArtist + ' ' + props?.songTitle)}`,
      '_blank',
    );
  };
  const searchForInstrumental = () => {
    global.open(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(props?.songArtist + ' ' + props?.songTitle + ' instrumental')}`,
      '_blank',
    );
  };
  const isSearchableForVideo = !!props.songTitle && !!props.songArtist;

  const videoId = getVideoId(props.data.video);
  const isVideoInvalid = !!props.data.video.trim() && !videoId;
  const instrumentalVideoId = getVideoId(props.data.instrumentalVideo);
  // Other users edit only the main version; the instrumental stays as it is
  const canEditInstrumental = isAdminUser();

  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText;
  const pasteFromClipboard = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      // Updater form, so edits made while the clipboard was being read aren't overwritten
      if (text) props.onChange((current) => ({ ...current, video: text }));
    } catch (e) {
      console.warn('Could not read the clipboard', e);
    }
  };
  const pasteButton = canPaste && (
    <Tooltip title="Replace with the link from the clipboard">
      <IconButton
        data-test="video-url-paste"
        aria-label="Paste from clipboard"
        color="secondary"
        onClick={pasteFromClipboard}>
        <Icon icon="ic:baseline-content-paste" />
      </IconButton>
    </Tooltip>
  );

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap' }} data-test="author-and-vid">
      <TextField
        data-test="author-name"
        sx={{ mt: 2 }}
        value={props.data.author}
        onChange={(e) => props.onChange({ ...props.data, author: e.target.value })}
        label="Author name (optional)"
        fullWidth
        size="small"
        helperText="Nickname of the person that created the .txt file."
      />
      <TextField
        data-test="author-url"
        sx={{ mt: 2 }}
        value={props.data.authorUrl}
        onChange={(e) => props.onChange({ ...props.data, authorUrl: e.target.value })}
        label="Author URL (optional)"
        helperText="Link to authors page/profile."
        fullWidth
        size="small"
      />
      <Box sx={{ display: 'flex', flexDirection: 'row', mt: 2, alignItems: 'center', width: '100%' }}>
        <TextField
          data-test="video-url"
          required
          value={props.data.video}
          onChange={(e) => props.onChange({ ...props.data, video: e.target.value })}
          label="YouTube Video URL"
          placeholder="https://www.youtube.com/watch?v="
          fullWidth
          size="small"
          error={isVideoInvalid}
          helperText={
            isVideoInvalid
              ? "This doesn't look like a link to a YouTube video. Use one like https://www.youtube.com/watch?v=xxxxxxxxx or https://youtu.be/xxxxxxxxx"
              : 'Link to YouTube video, eg https://www.youtube.com/watch?v=xxxxxxxxx or https://youtu.be/xxxxxxxxx. Use the search button to look for it on YouTube'
          }
          name="videoUrl"
          {...inputAction(searchForVideo, isSearchableForVideo, 'Lookup', pasteButton)}
        />
      </Box>
      {videoId && (
        <div className="mt-2 aspect-video w-full min-w-0">
          <YouTube videoId={videoId} opts={playerOpts} className="size-full" iframeClassName="size-full" />
        </div>
      )}
      {canEditInstrumental && (
        <>
          <Box sx={{ display: 'flex', flexDirection: 'row', mt: 2, alignItems: 'center', width: '100%' }}>
            <TextField
              data-test="instrumental-video-url"
              value={props.data.instrumentalVideo}
              onChange={(e) => props.onChange({ ...props.data, instrumentalVideo: e.target.value })}
              label="Instrumental YouTube Video URL (optional)"
              placeholder="https://www.youtube.com/watch?v="
              fullWidth
              size="small"
              helperText="Version without vocals of the same recording, so it stays in sync with the lyrics. Players can pick it in the song settings"
              name="instrumentalVideoUrl"
              {...inputAction(searchForInstrumental, isSearchableForVideo)}
            />
          </Box>
          {instrumentalVideoId && (
            <div className="mt-2 aspect-video w-full min-w-0">
              <YouTube
                videoId={instrumentalVideoId}
                opts={playerOpts}
                className="size-full"
                iframeClassName="size-full"
              />
            </div>
          )}
        </>
      )}
    </Box>
  );
}
