import { Button, ButtonGroup, Typography } from '@mui/material';
import { cloneDeep } from 'es-toolkit';
import { SetStateAction, useEffect, useMemo, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { useWindowSize } from 'react-use';
import createPersistedState from 'use-persisted-state';

import { GAME_MODE, Note, seconds, SingSetup, Song } from '~/interfaces';
import { Icon } from '~/modules/elements/akui/icon';
import { VideoState } from '~/modules/elements/video-player/index';
import getCurrentBeat from '~/modules/game-engine/game-state/helpers/get-current-beat';
import useQueryParam from '~/modules/hooks/use-query-param';
import { SongVersion, toSongVersion } from '~/modules/songs/song-version';
import { SongTiming } from '~/modules/songs/unverified-songs/types';
import getSongBeatLength from '~/modules/songs/utils/get-song-beat-length';
import getSongTiming from '~/modules/songs/utils/get-song-timing';
import isNotesSection from '~/modules/songs/utils/is-notes-section';
import { getFirstNoteStartFromSections } from '~/modules/songs/utils/notes-selectors';
import addHeadstart from '~/modules/songs/utils/process-song/add-headstart';
import keepInstrumentalInSync from '~/modules/songs/utils/process-song/keep-instrumental-in-sync';
import normaliseGap from '~/modules/songs/utils/process-song/normalise-gap';
import normaliseLyricSpaces from '~/modules/songs/utils/process-song/normalise-lyric-spaces';
import normaliseSectionPaddings from '~/modules/songs/utils/process-song/normalise-section-paddings';
import toInstrumentalVersion from '~/modules/songs/utils/to-instrumental-version';
import { isAdminUser } from '~/routes/admin/admin-password';
import AdjustPlayback from '~/routes/convert/steps/sync-lyrics-to-video/components/adjust-playback';
import AutoAlignNotice, {
  AutoAlignProps,
} from '~/routes/convert/steps/sync-lyrics-to-video/components/auto-align-notice';
import EditSection, { ChangeRecord } from '~/routes/convert/steps/sync-lyrics-to-video/components/edit-section';
import ManipulateBpm from '~/routes/convert/steps/sync-lyrics-to-video/components/manipulate-bpm';
import SectionSlider from '~/routes/convert/steps/sync-lyrics-to-video/components/section-slider';
import ShiftGap from '~/routes/convert/steps/sync-lyrics-to-video/components/shift-gap';
import ShiftVideoGap from '~/routes/convert/steps/sync-lyrics-to-video/components/shift-video-gap';
import getLyricsCoverage from '~/routes/convert/steps/sync-lyrics-to-video/helpers/get-lyrics-coverage';
import seekPrecisely, { SECTION_LEAD_IN } from '~/routes/convert/steps/sync-lyrics-to-video/helpers/seek-precisely';
import useCurrentSectionIndex from '~/routes/game/singing/hooks/use-current-section-index';
import Player, { PlayerRef } from '~/routes/game/singing/player';

import ShortcutIndicator from './components/shortcut-indicator';

interface Props extends AutoAlignProps {
  song: Song;
  onUpdate?: (song: Song) => void;
  visible: boolean;
  autoplayFirstSection?: boolean;
}

const shiftGap = (song: Song, gapShift: number): Song => ({ ...song, gap: song.gap + gapShift });
const shiftVideoGap = (song: Song, gapShift: number): Song => ({ ...song, videoGap: (song.videoGap ?? 0) + gapShift });
const shiftInstrumental = (song: Song, gapShift: number, videoGapShift: number): Song =>
  song.instrumental
    ? {
        ...song,
        instrumental: {
          ...song.instrumental,
          gap: song.instrumental.gap + gapShift,
          videoGap: (song.instrumental.videoGap ?? 0) + videoGapShift,
        },
      }
    : song;
// A separate instrumental BPM keeps its speed ratio to the original
const setBpm = (song: Song, bpm: number): Song => ({
  ...song,
  bpm,
  instrumental: song.instrumental?.bpm
    ? { ...song.instrumental, bpm: (song.instrumental.bpm * bpm) / song.bpm }
    : song.instrumental,
});

const resolveUpdate = <T,>(update: SetStateAction<T>, current: T) =>
  typeof update === 'function' ? (update as (value: T) => T)(current) : update;

const applyChanges = (song: Song, changes: ChangeRecord[]) => ({
  ...song,
  tracks: song.tracks.map((track, trackIndex) => {
    const changeList = changes.filter((change) => change.track === trackIndex);

    let sections = [...track.sections].filter(isNotesSection);

    changeList.forEach((change) => {
      if (change.type === 'delete') {
        sections = sections.filter((_, index) => index !== change.section);
      } else if (change.type === 'shift') {
        const shift = change.shift - getFirstNoteStartFromSections([sections[change.section]]);
        sections = sections.map((section, index) => {
          if (index < change.section) return section;

          return { ...section, notes: section.notes.map((note) => ({ ...note, start: note.start + shift })) };
        });
      }
    });

    return { ...track, sections };
  }),
});

const applyTrackNames = (song: Song, trackNames: (string | undefined)[]): Song => ({
  ...song,
  tracks: song.tracks.map((track, index) => ({
    ...track,
    name: trackNames[index] ?? track.name,
  })),
});

const applyLyricChanges = (song: Song, lyricChanges: Record<number, Record<number, Record<number, string>>>) => ({
  ...song,
  tracks: song.tracks.map((track, trackIndex) => {
    const trackLyricChanges = lyricChanges[trackIndex] ?? {};

    return {
      ...track,
      sections: track.sections.map((section, sectionIndex) => {
        const sectionLyricChanges = trackLyricChanges[sectionIndex] ?? {};

        if (!isNotesSection(section)) return section;

        return {
          ...section,
          notes: section.notes.map((note, noteIndex) => ({
            ...note,
            lyrics: sectionLyricChanges[noteIndex] ?? note.lyrics,
          })),
        };
      }),
    };
  }),
});

const LOW_LYRICS_COVERAGE_THRESHOLD = 0.5;

const usePlaybackSpeed = createPersistedState<number>('edit-song-playback-speed');

export default function EditSong({
  song,
  onUpdate,
  visible,
  autoplayFirstSection,
  autoAlign,
  isAutoAlignReverted,
  onAutoAlignRevertedChange,
}: Props) {
  // State, not a ref: the controls below render only once the player handle is attached
  const [player, setPlayer] = useState<PlayerRef | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = usePlaybackSpeed(1);
  const [playerState, setPlayerState] = useState(VideoState.UNSTARTED);
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const [hasAutoplayed, setHasAutoplayed] = useState(false);
  const [videoDuration, setVideoDuration] = useState<seconds>(0);
  const { width } = useWindowSize();
  const playerWidth = Math.min(width - 16, 824);
  const playerHeight = (playerWidth / 16) * 9;

  // Timings are per video; notes, tempo and lyrics are shared by both versions
  // The admin review queue opens reports about the instrumental straight on its video
  const initialVersion = toSongVersion(useQueryParam('version'));
  const [version, setVersion] = useState<SongVersion>(initialVersion);
  const [gapShifts, setGapShifts] = useState<Record<SongVersion, string>>({ original: '0', instrumental: '0' });
  const [videoGapShifts, setVideoGapShifts] = useState<Record<SongVersion, number>>({ original: 0, instrumental: 0 });
  const canEditInstrumental = !!song.instrumental && isAdminUser();
  const activeVersion: SongVersion = canEditInstrumental ? version : 'original';
  const gapShift = gapShifts[activeVersion];
  const videoGapShift = videoGapShifts[activeVersion];
  const setGapShift = (update: SetStateAction<string>) =>
    setGapShifts((current) => ({ ...current, [activeVersion]: resolveUpdate(update, current[activeVersion]) }));
  const setVideoGapShift = (update: SetStateAction<number>) =>
    setVideoGapShifts((current) => ({ ...current, [activeVersion]: resolveUpdate(update, current[activeVersion]) }));
  const [overrideBpm, setOverrideBpm] = useState<number>(song.bpm);
  const [changeRecords, setChangeRecords] = useState<ChangeRecord[]>([]);
  const [trackNames, setTrackNames] = useState(song.tracks.map((track) => track.name ?? undefined));
  const [lyricChanges, setLyricChanges] = useState<Record<number, Record<number, Record<number, string>>>>({});

  const editedSong = useMemo(() => {
    let processed = cloneDeep(song);

    processed = keepInstrumentalInSync(processed, (original) => addHeadstart(normaliseGap(original)));
    processed = normaliseSectionPaddings(processed);
    if (!isNaN(Number(gapShifts.original))) processed = shiftGap(processed, Number(gapShifts.original));
    processed = shiftVideoGap(processed, videoGapShifts.original);
    const instrumentalGapShift = Number(gapShifts.instrumental);
    processed = shiftInstrumental(
      processed,
      isNaN(instrumentalGapShift) ? 0 : instrumentalGapShift,
      videoGapShifts.instrumental,
    );
    processed = setBpm(processed, overrideBpm);
    processed = applyChanges(processed, changeRecords);
    processed = applyTrackNames(processed, trackNames);
    processed = applyLyricChanges(processed, lyricChanges);
    processed = normaliseSectionPaddings(processed);
    processed = normaliseLyricSpaces(processed);

    return processed;
  }, [gapShifts, videoGapShifts, song, overrideBpm, changeRecords, trackNames, lyricChanges]);

  useEffect(() => {
    onUpdate?.(editedSong);
  }, [onUpdate, editedSong]);

  // Replaces manual changes to the gap and tempo, but keeps edited verses and lyrics
  const setTiming = ({ bpm, firstNoteMs }: SongTiming) => {
    const unshifted = getSongTiming({ ...addHeadstart(normaliseGap(song)), bpm });
    setOverrideBpm(bpm);
    setGapShifts((current) => ({ ...current, original: String(Math.round(firstNoteMs - unshifted.firstNoteMs)) }));
  };

  // The version being synced; everything below works on it as if it was the only one
  const newSong = activeVersion === 'instrumental' ? toInstrumentalVersion(editedSong) : editedSong;

  const singSetup = useMemo<SingSetup>(
    () => ({
      id: 'test',
      mode: GAME_MODE.DUEL,
      players: [
        { number: 0, track: 0 },
        { number: 1, track: song.tracks.length - 1 },
      ],
      tolerance: 6,
    }),
    [song],
  );

  // The instrumental's tempo ratio to the original, which setBpm keeps; taken from the loaded song so a cleared field can't break it
  const bpmScale = activeVersion === 'instrumental' && song.instrumental?.bpm ? song.instrumental.bpm / song.bpm : 1;
  const beatLength = getSongBeatLength(newSong);
  const lyricsCoverage = getLyricsCoverage(newSong, videoDuration);
  const notesSections = useMemo(() => newSong.tracks[0].sections.filter(isNotesSection), [newSong]);
  const currentSectionIndex = useCurrentSectionIndex(notesSections, player, beatLength, newSong.gap);

  useEffect(() => {
    if (!visible) {
      player?.pause();
    }
  }, [visible, player]);

  useEffect(() => {
    player?.setPlaybackSpeed(playbackSpeed);
  }, [playbackSpeed, playerState, player]);

  // No computed default param - React Compiler can't compile those and would skip this whole component
  const seekToNote = (note?: Note, padding?: seconds) => {
    if (note && player) {
      const target = (note.start * beatLength + newSong.gap) / 1000 - (padding ?? SECTION_LEAD_IN * playbackSpeed);
      seekPrecisely(player, target);
    }
  };

  const seekToFirstSection = (padding?: seconds) => {
    seekToSection(0, padding);
  };

  const seekToSection = (sectionIndex: number, padding?: seconds) => {
    if (notesSections.length === 0) return;

    const finalSectionIndex = Math.max(Math.min(sectionIndex, notesSections.length - 1), 0);
    seekToNote(notesSections[finalSectionIndex].notes[0], padding);
  };

  useEffect(() => {
    if (!autoplayFirstSection || hasAutoplayed || !isPlayerReady || !player || !visible) return;

    setHasAutoplayed(true);
    seekToFirstSection();
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplayFirstSection, hasAutoplayed, isPlayerReady, player, visible]);

  const seekToSubsequentSection = async (direction: -1 | 1, padding?: seconds) => {
    if (!player) return;
    const currentBeat = getCurrentBeat(await player.getCurrentTime(), beatLength, newSong.gap);
    const targetSectionIndex = notesSections.filter((section) => section.start <= currentBeat).length - 1 + direction;

    const finalSectionIndex = Math.max(Math.min(targetSectionIndex, notesSections.length - 1), 0);

    seekToSection(finalSectionIndex, padding);
  };

  const seekToNextSection = (padding?: seconds) => {
    seekToSubsequentSection(1, padding);
  };
  const seekToPreviousSection = (padding?: seconds) => {
    seekToSubsequentSection(-1, padding);
  };

  const seekToLastSection = (padding?: seconds) => {
    seekToSection(notesSections.length - 1, padding);
  };

  useHotkeys(
    '1',
    () => {
      setPlaybackSpeed(0.25);
    },
    [newSong, setPlaybackSpeed],
  );
  useHotkeys(
    '2',
    () => {
      setPlaybackSpeed(0.5);
    },
    [newSong, setPlaybackSpeed],
  );
  useHotkeys(
    '3',
    () => {
      setPlaybackSpeed(1);
    },
    [newSong, setPlaybackSpeed],
  );
  useHotkeys(
    '4',
    () => {
      setPlaybackSpeed(2);
    },
    [newSong, setPlaybackSpeed],
  );

  useHotkeys(
    'q',
    () => {
      seekToFirstSection();
    },
    [newSong, seekToFirstSection],
  );
  useHotkeys(
    'w',
    () => {
      seekToPreviousSection();
    },
    [newSong, seekToPreviousSection],
  );
  useHotkeys(
    'e',
    () => {
      seekToNextSection();
    },
    [newSong, seekToNextSection],
  );
  useHotkeys(
    'r',
    () => {
      seekToLastSection();
    },
    [newSong],
  );
  useHotkeys(
    'a',
    () => {
      setGapShift((current) => String(Number(current) - 50));
    },
    [activeVersion],
  );
  useHotkeys(
    's',
    () => {
      setGapShift((current) => String(Number(current) + 50));
    },
    [activeVersion],
  );

  useHotkeys('z', () => {
    setOverrideBpm((current) => current - 0.1);
  });
  useHotkeys('x', () => {
    setOverrideBpm((current) => current + 0.1);
  });

  return (
    <div className={visible ? 'grid grid-cols-12 gap-4' : 'hidden'}>
      {autoAlign?.aligned && activeVersion === 'original' && (
        <div className="col-span-12">
          <AutoAlignNotice
            autoAlign={autoAlign}
            isReverted={isAutoAlignReverted}
            onRevertedChange={(reverted) => {
              setTiming(reverted ? autoAlign.submitted : autoAlign.aligned!);
              onAutoAlignRevertedChange?.(reverted);
            }}
          />
        </div>
      )}
      <div className="col-span-12 sm:col-span-8" data-test="player-container">
        {canEditInstrumental && (
          <div className="mb-2 flex items-center gap-3">
            <span className="text-sm">Syncing version:</span>
            <ButtonGroup size="small" data-test="song-version">
              {(['original', 'instrumental'] as const).map((value) => (
                <Button
                  key={value}
                  data-test={`song-version-${value}`}
                  variant={activeVersion === value ? 'contained' : 'outlined'}
                  onClick={() => setVersion(value)}>
                  {value === 'original' ? 'Original' : 'Instrumental'}
                </Button>
              ))}
            </ButtonGroup>
            <span className="text-xs">Gaps are separate for each video; lyrics, tempo and verses are shared.</span>
          </div>
        )}
        <div style={{ width: playerWidth, height: playerHeight }}>
          <Player
            onStatusChange={setPlayerState}
            onVideoDurationLoad={setVideoDuration}
            onReady={() => setIsPlayerReady(true)}
            key={newSong.video}
            song={newSong}
            showControls
            autoplay={false}
            width={playerWidth}
            height={playerHeight}
            ref={setPlayer}
            effectsEnabled={false}
            singSetup={singSetup}
            onSongEnd={() => undefined}
          />
        </div>
        {lyricsCoverage !== null && lyricsCoverage < LOW_LYRICS_COVERAGE_THRESHOLD && (
          <div className="text-warning mt-2 flex items-center gap-1 text-sm" data-test="low-lyrics-coverage-warning">
            <Icon icon="ic:baseline-warning" />
            Lyrics cover only {Math.round(lyricsCoverage * 100)}% of the video
          </div>
        )}
      </div>
      <div className="col-span-12 flex flex-col gap-4 sm:col-span-4">
        {player && (
          <>
            <AdjustPlayback player={player} playbackSpeed={playbackSpeed} setPlaybackSpeed={setPlaybackSpeed} />
            <div className="flex flex-col gap-1">
              <SectionSlider
                notesSections={notesSections}
                currentSectionIndex={currentSectionIndex}
                onSeekSection={seekToSection}
              />
              <div className="flex justify-between">
                <ShortcutIndicator shortcutKey="q">
                  <Button variant="outlined" size="small" onClick={() => seekToSection(0)}>
                    First section
                  </Button>
                </ShortcutIndicator>
                <ShortcutIndicator shortcutKey="w">
                  <Button variant="outlined" size="small" onClick={() => seekToPreviousSection()}>
                    Prev
                  </Button>
                </ShortcutIndicator>
                <ShortcutIndicator shortcutKey="e">
                  <Button variant="outlined" size="small" onClick={() => seekToNextSection()}>
                    Next
                  </Button>
                </ShortcutIndicator>
                <ShortcutIndicator shortcutKey="r">
                  <Button variant="outlined" size="small" onClick={() => seekToLastSection()}>
                    Last section
                  </Button>
                </ShortcutIndicator>
              </div>
            </div>
          </>
        )}
        {!player && <h2 className="text-xl">Start the song to see the manipulation form</h2>}
      </div>
      {player && (
        <>
          <div className="col-span-12 sm:col-span-8">
            <div className="flex flex-1 flex-col-reverse gap-5 sm:flex-row">
              <ShiftVideoGap
                player={player}
                playbackSpeed={playbackSpeed}
                onChange={(newShift) => {
                  const delta = newShift - videoGapShift;
                  setVideoGapShift(newShift);
                  // video gap is not automatically added to gap, need to adjust it here directly
                  setGapShift((current) =>
                    !isNaN(Number(current)) ? String(Number(current) + delta * 1000) : current,
                  );
                }}
                current={videoGapShift}
                finalGap={newSong.videoGap}
              />
              <ShiftGap
                player={player}
                playbackSpeed={playbackSpeed}
                onChange={setGapShift}
                current={gapShift}
                finalGap={newSong.gap}
              />
            </div>
          </div>
          <div className="hidden sm:col-span-4 sm:block">
            <div className="mb-2 text-xs">
              Use <strong>Video shift gap</strong> to crop the beginning of the video if it starts with an intro.
            </div>
            <div className="mb-2 text-xs">
              Use <strong>Lyrics shift gap</strong> to sync the start of the lyrics to the video. You can lower the{' '}
              <strong>Playback speed</strong> above to make sure you got it just right.{' '}
            </div>
          </div>
          <div className="col-span-12 sm:col-span-8">
            <Typography variant={'h5'} sx={{ mb: 2 }}>
              Advanced
            </Typography>
            <ManipulateBpm
              // Shown and estimated in the synced version's tempo; stored as the original's
              onChange={(bpm) => setOverrideBpm(bpm / bpmScale)}
              onUseCurrentTime={async () => Math.round((await player?.getCurrentTime()) ?? 0)}
              current={overrideBpm * bpmScale}
              song={newSong}
            />
          </div>
          <div className="hidden sm:col-span-4 sm:block">
            <div className="mb-2 text-xs">
              If the lyrics desynchronise over time, probably the tempo (BPM) of the lyrics is wrong.
            </div>
            <div className="mb-2 text-xs">
              You can either use <strong>Last note end time</strong> - enter the millisecond when the last note should
              end (seek through the video for the moment as <strong>Current time</strong> panel show the exact
              millisecond) and a suggested BPM value will appear below.
            </div>
            <div className="mb-2 text-xs">
              <strong>Tempo (BPM)</strong> field allows to fine-tune the tempo.
            </div>
          </div>
          <div className="col-span-12 sm:col-span-8">
            <EditSection
              playbackSpeed={playbackSpeed}
              song={newSong}
              videoDuration={videoDuration}
              beatLength={beatLength}
              player={player}
              onRecordChange={setChangeRecords}
              onTrackNameChange={(track, newName) =>
                setTrackNames((current) => {
                  const newNames = [...current];
                  newNames[track] = newName === '' ? undefined : newName;

                  return newNames;
                })
              }
              lyricChanges={lyricChanges}
              onLyricChange={(change) =>
                setLyricChanges((current) => ({
                  ...current,
                  [change.track]: {
                    ...current[change.track],
                    [change.section]: {
                      ...current[change.track]?.[change.section],
                      [change.noteIndex]: change.newLyric,
                    },
                  },
                }))
              }
            />
          </div>
          <div className="hidden sm:col-span-4 sm:block">
            <div className="mb-2 text-xs">
              If the lyrics there are more lyrics than in the video or there are longer/shorter interludes between
              verses, you can <strong>Edit verses</strong>.
            </div>
            <div className="mb-2 text-xs">Select a verse by clicking on it.</div>
            <div className="mb-2 text-xs">
              You can either <strong>Change its start beat</strong> (which will &quot;move in time&quot; the verse and
              all subsequent ones) or <strong>Delete it</strong> (it won&#39;t affect the timing of other verses). You
              can also edit the lyrics of each note.
            </div>
            <div className="mb-2 text-xs">
              <strong>List of changes</strong> on the right allows you to see and undo the actions one by one.
            </div>
          </div>
        </>
      )}
    </div>
  );
}
