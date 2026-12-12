import { useState } from 'react';
import { Helmet } from 'react-helmet';
import { useAsync } from 'react-use';

import { useBackground } from '~/modules/elements/background-context';
import events from '~/modules/game-events/game-events';
import { useEventEffect } from '~/modules/game-events/hooks';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import useKeyboardNav, { KeyboardNavContext } from '~/modules/hooks/use-keyboard-nav';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import { fetchPerformanceRecording } from '~/modules/songs/stats/performance-recording';
import LayoutGame from '~/routes/layout-game';

import { HistoryPageView } from './history-page-view';
import { PlayHistoryEntry, usePlayHistory } from './use-play-history';

function HistoryPage() {
  useBackground(true);
  useBackgroundMusic(false);
  const navigate = useSmoothNavigate();
  const goBack = () => navigate('menu/');
  const { groups, loading } = usePlayHistory();
  const [picked, setPicked] = useState<PlayHistoryEntry>();
  // The latest run until another is picked
  const selected = picked ?? groups[0]?.entries[0];

  const recordingId = selected?.recordingId;
  // Read again once the run just sung has its recording written, if History opened before that
  const [recordingWrites, setRecordingWrites] = useState(0);
  useEventEffect(events.performanceRecordingStored, (id) => {
    if (id === recordingId) setRecordingWrites((count) => count + 1);
  });
  const recording = useAsync(
    async () => (recordingId ? fetchPerformanceRecording(recordingId) : null),
    [recordingId, recordingWrites],
  );

  // The breakdown and the rail sit side by side, so all four arrows navigate by position
  const { register } = useKeyboardNav({ onBackspace: goBack, direction: 'horizontal-vertical', title: 'History' });

  return (
    <LayoutGame>
      <Helmet>
        <title>History | AllKaraoke.Party</title>
      </Helmet>
      <KeyboardNavContext value={register}>
        <HistoryPageView
          groups={groups}
          loading={loading}
          selected={selected}
          onSelect={setPicked}
          // A recording that fails to load is as good as none
          recording={recording.loading ? undefined : (recording.value ?? null)}
          onBack={goBack}
        />
      </KeyboardNavContext>
    </LayoutGame>
  );
}

export default HistoryPage;
