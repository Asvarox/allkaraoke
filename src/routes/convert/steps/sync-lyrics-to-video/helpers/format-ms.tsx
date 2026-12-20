import { Button, Tooltip } from '@mui/material';
import { YouTubePlayer } from 'react-youtube';

import { seconds } from '~/interfaces';
import GameState from '~/modules/game-engine/game-state/game-state';
import { Pre } from '~/routes/convert/elements';
import seekPrecisely, { SECTION_LEAD_IN } from '~/routes/convert/steps/sync-lyrics-to-video/helpers/seek-precisely';
import { PlayerRef } from '~/routes/game/singing/player';

const formatMs = (msec: number) => {
  const sign = msec <= -1 ? '-' : '';
  const absolute = Math.abs(msec);
  const minutes = Math.floor(absolute / 1000 / 60);
  const seconds = Math.floor(absolute / 1000) - minutes * 60;
  const miliseconds = Math.floor(absolute % 1000);

  return `${sign}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(miliseconds).padStart(3, '0')}`;
};

const ytPlayerAdapter = (player: PlayerRef | YouTubePlayer): PlayerRef => {
  if ('playVideo' in player) {
    return {
      play: () => player.playVideo(),
      pause: () => player.pauseVideo(),
      seekTo: (timeSec: seconds) => player.seekTo(timeSec, true),
      setPlaybackSpeed: (rate) => player.setPlaybackRate(rate),
      // YouTube reports seconds, PlayerRef milliseconds
      getCurrentTime: async () => (await player.getCurrentTime()) * 1000,
    };
  }

  return player;
};

export const msec = (ms: number | undefined, player?: PlayerRef | YouTubePlayer | null, playbackSpeed = 1) => (
  <Tooltip title="Click to play the moment just before this time" placement={'top'} arrow>
    <Button
      sx={{ py: 0.15, mb: 0.5 }}
      variant={'contained'}
      size="small"
      disabled={!player}
      onClick={
        player
          ? () => {
              GameState.resetPlayerNotes();
              seekPrecisely(ytPlayerAdapter(player), (ms ?? 0) / 1000 - SECTION_LEAD_IN * playbackSpeed);
            }
          : undefined
      }>
      <Pre>{formatMs(ms ?? 0)}</Pre>
    </Button>
  </Tooltip>
);

export default formatMs;
