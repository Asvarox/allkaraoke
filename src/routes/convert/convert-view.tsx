import { Alert, AlertTitle, Box, Button, Step, StepButton } from '@mui/material';
import Stepper from '@mui/material/Stepper';
import { StyledEngineProvider } from '@mui/material/styles';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import useSWR from 'swr';
import { ValuesType } from 'utility-types';
import { Link } from 'wouter';

import { Song } from '~/interfaces';
import { Icon } from '~/modules/elements/akui/icon';
import { useBackground } from '~/modules/elements/background-context';
import useBackgroundMusic from '~/modules/hooks/use-background-music';
import useQueryParam from '~/modules/hooks/use-query-param';
import useSmoothNavigate from '~/modules/hooks/use-smooth-navigate';
import useSongIndex from '~/modules/songs/hooks/use-song-index';
import { getSongVersionKey } from '~/modules/songs/song-version';
import SongDao from '~/modules/songs/songs-service';
import { SongAutoAlignment } from '~/modules/songs/unverified-songs/types';
import convertTxtToSong, { getVideoId } from '~/modules/songs/utils/convert-txt-to-song';
import getSongId from '~/modules/songs/utils/get-song-id';
import setQueryParam from '~/modules/utils/set-query-param';
import { getAdminPassword, isAdminUser } from '~/routes/admin/admin-password';
import {
  AdminReviewSaveTarget,
  persistAdminReviewSong,
  saveAdminReviewSongInBackground,
} from '~/routes/admin/background-song-save';
import {
  getNextAdminReviewSongProcessingUrl,
  parseAdminReviewQueue,
} from '~/routes/admin/unverified-song-processing-queue';
import { ADMIN_REVIEW_SONGS_SWR_KEY, listAdminReviewSongs } from '~/routes/admin/unverified-songs-admin-api';
import { armVerificationAutoplay, useVerificationAutoplay } from '~/routes/admin/verification-autoplay';
import { VerifiedSongsCounter } from '~/routes/admin/verified-songs-counter-badge';
import AuthorAndVideo, { AuthorAndVidEntity } from '~/routes/convert/steps/author-and-video';
import BasicData, { BasicDataEntity } from '~/routes/convert/steps/basic-data';
import SongMetadata, { SongMetadataEntity } from '~/routes/convert/steps/song-metadata';
import SyncLyricsToVideo from '~/routes/convert/steps/sync-lyrics-to-video';
import { shareSong } from '~/routes/edit/share-songs-modal';

interface Props {
  song?: Song;
  adminUnverifiedSongId?: string;
  /** A library song opened from the admin review queue because players reported it */
  adminReportedSongId?: string;
  /** Set when the reports are about the instrumental video */
  adminReportedVersion?: 'instrumental';
  /** Set when the auto-align job checked this unverified song */
  autoAlign?: SongAutoAlignment;
}

function isEmptyValue<T>(v: T | T[] | undefined) {
  return Array.isArray(v) ? v.length === 0 : !v;
}

// Kept out of the component: React Compiler can't compile `||` inside a try block
const getVideoIdOrFallback = (videoUrl: string, fallback: string) => getVideoId(videoUrl) || fallback;

// A changed instrumental video starts from the original's timings, as the old ones belonged to the previous video
const withInstrumentalVideo = (song: Song, instrumentalVideoUrl: string): Song => {
  const video = getVideoId(instrumentalVideoUrl);
  if (!video) return { ...song, instrumental: undefined };
  if (song.instrumental?.video === video) return song;

  return {
    ...song,
    instrumental: { video, gap: song.gap, videoGap: song.videoGap, volume: song.instrumental?.volume },
  };
};

const steps = ['basic-data', 'author-and-video', 'sync', 'metadata'] as const;

const getBasicDataFromSong = (song?: Song): BasicDataEntity => ({
  sourceUrl: song?.sourceUrl ?? '',
  txtInput: '',
});

const getAuthorAndVideoFromSong = (song?: Song): AuthorAndVidEntity => ({
  author: song?.author ?? '',
  authorUrl: song?.authorUrl ?? '',
  video: song?.video ? `https://www.youtube.com/watch?v=${song.video}` : '',
  instrumentalVideo: song?.instrumental ? `https://www.youtube.com/watch?v=${song.instrumental.video}` : '',
});

const getMetadataEntityFromSong = (song?: Song): SongMetadataEntity => ({
  artist: song?.artist ?? '',
  title: song?.title ?? '',
  realBpm: song?.realBpm ? String(song.realBpm) : '',
  year: song?.year ?? '',
  language: song?.language ?? [],
  volume: song?.volume ?? 70,
  instrumentalVolume: song?.instrumental?.volume,
  previewStart: song?.previewStart ?? undefined,
  previewEnd: song?.previewEnd ?? undefined,
  genre: song?.genre,
  edition: song?.edition,
  artistOrigin: song?.artistOrigin,
});

const errorStepProps = (error: 'duplicate' | 'invalid' | false) =>
  error
    ? {
        // 24px like MUI's numbered step icon; same red as the label
        icon: (
          <Box component="span" sx={{ display: 'flex', color: 'error.main' }} data-test={`step-${error}`}>
            <Icon icon="ic:baseline-error" size={6} />
          </Box>
        ),
        sx: { '& .MuiStepLabel-label': { color: 'error.main' } },
      }
    : {};

export default function ConvertView({
  song,
  adminUnverifiedSongId,
  adminReportedSongId,
  adminReportedVersion,
  autoAlign,
}: Props) {
  const isEdit = !!song;
  const { data: songs } = useSongIndex(true);
  useBackground(false);
  const navigate = useSmoothNavigate();
  useBackgroundMusic(false);
  const initialStep = useQueryParam('step') as ValuesType<typeof steps> | null;
  const [currentStep, setCurrentStep] = useState(Math.max(0, steps.indexOf(initialStep!)));
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const redirect = useQueryParam('redirect');
  const adminProcessingQueue = parseAdminReviewQueue(useQueryParam('processQueue'));
  const isAdminProcessingQueue = !!adminProcessingQueue;
  const [isAutoAlignReverted, setIsAutoAlignReverted] = useState(false);
  const adminReviewTarget: AdminReviewSaveTarget | undefined = adminUnverifiedSongId
    ? {
        key: adminUnverifiedSongId,
        sharedSongId: adminUnverifiedSongId,
        autoAlignReview: song && { openedSong: song, isReverted: isAutoAlignReverted },
      }
    : adminReportedSongId
      ? adminReportedVersion
        ? { key: getSongVersionKey(adminReportedSongId, adminReportedVersion), version: adminReportedVersion }
        : { key: adminReportedSongId }
      : undefined;
  const autoplayFirstSection = useVerificationAutoplay(!!adminReviewTarget && isAdminProcessingQueue);

  // Prefetch the queue so saving can redirect to the next song without waiting for a request.
  const { data: prefetchedReviewSongs } = useSWR(
    adminReviewTarget && isAdminProcessingQueue ? ([ADMIN_REVIEW_SONGS_SWR_KEY, getAdminPassword()] as const) : null,
    ([, password]) => listAdminReviewSongs(password),
    { keepPreviousData: true },
  );

  useEffect(() => {
    if (steps[currentStep]) {
      setQueryParam({ step: steps[currentStep] });
    }
  }, [currentStep]);

  useEffect(() => {
    const queryStepIndex = steps.indexOf(initialStep!);

    if (queryStepIndex >= 0) {
      setCurrentStep((current) => (current === queryStepIndex ? current : queryStepIndex));
    }
  }, [initialStep]);

  const [basicData, setBasicData] = useState<BasicDataEntity>(() => getBasicDataFromSong(song));
  const [authorAndVid, setAuthorAndVid] = useState<AuthorAndVidEntity>(() => getAuthorAndVideoFromSong(song));
  const [metadataEntity, setMetadataEntity] = useState<SongMetadataEntity>(() => getMetadataEntityFromSong(song));

  const [editedSong, setEditedSong] = useState<Song | undefined>(song);

  useEffect(() => {
    setBasicData(getBasicDataFromSong(song));
    setAuthorAndVid(getAuthorAndVideoFromSong(song));
    setMetadataEntity(getMetadataEntityFromSong(song));
    setEditedSong(song);
  }, [song]);

  const conversionResult: Song | undefined = useMemo(() => {
    try {
      if (isEdit)
        return withInstrumentalVideo(
          {
            ...song,
            video: getVideoIdOrFallback(authorAndVid.video, song.video),
            author: authorAndVid.author,
            authorUrl: authorAndVid.authorUrl,
            sourceUrl: basicData.sourceUrl,
          },
          authorAndVid.instrumentalVideo,
        );
      if (!basicData.txtInput) return undefined;
      const result = convertTxtToSong(
        basicData.txtInput,
        authorAndVid.video,
        authorAndVid.author,
        authorAndVid.authorUrl,
        basicData.sourceUrl,
      );

      return withInstrumentalVideo(result, authorAndVid.instrumentalVideo);
    } catch (e: unknown) {
      console.error(e);
    }
    return undefined;
  }, [
    basicData.txtInput,
    authorAndVid.video,
    authorAndVid.instrumentalVideo,
    authorAndVid.author,
    authorAndVid.authorUrl,
    basicData.sourceUrl,
    song,
    isEdit,
  ]);

  // Only built-in songs count as duplicates - local songs are the user's own copies, not part of the game.
  // When editing, skip the edited song itself; unverified songs aren't in the index, so a match is a real duplicate
  const otherSongs = useMemo(() => {
    const builtInSongs = songs?.filter((addedSong) => addedSong.isBuiltIn);

    return isEdit && !adminUnverifiedSongId
      ? builtInSongs?.filter((addedSong) => SongDao.generateSongFile(addedSong) !== SongDao.generateSongFile(song))
      : builtInSongs;
  }, [songs, song, isEdit, adminUnverifiedSongId]);

  const duplicateByName = useMemo(
    () =>
      conversionResult
        ? otherSongs?.find(
            (addedSong) => SongDao.generateSongFile(addedSong) === SongDao.generateSongFile(conversionResult),
          )
        : undefined,
    [otherSongs, conversionResult],
  );

  const currentVideoId = getVideoId(authorAndVid.video);
  const duplicateByVideo = useMemo(
    () => (currentVideoId ? otherSongs?.find((addedSong) => addedSong.video === currentVideoId) : undefined),
    [otherSongs, currentVideoId],
  );
  const possibleDuplicate = duplicateByName ?? duplicateByVideo;

  // Prefill empty fields once per source (txt or edited song), so fields the user clears stay cleared
  const prefilledFromSource = useRef<unknown>(null);
  useEffect(() => {
    const source = isEdit ? song : basicData.txtInput;
    if (conversionResult && prefilledFromSource.current !== source) {
      prefilledFromSource.current = source;
      if (!!conversionResult.video && !authorAndVid.video) {
        setAuthorAndVid((current) => ({
          ...current,
          video: `https://www.youtube.com/watch?v=${conversionResult.video}`,
        }));
      }
      // The instrumental field overrides the txt's own, so it starts from what the txt has
      const txtInstrumental =
        !isEdit && !authorAndVid.instrumentalVideo && convertTxtToSong(basicData.txtInput).instrumental;
      if (txtInstrumental) {
        setAuthorAndVid((current) => ({
          ...current,
          instrumentalVideo: `https://www.youtube.com/watch?v=${txtInstrumental.video}`,
        }));
      }
      if (!!conversionResult.author && !authorAndVid.author) {
        setAuthorAndVid((current) => ({
          ...current,
          author: current.author || conversionResult?.author || '',
          authorUrl: current.authorUrl || conversionResult?.authorUrl || '',
        }));
      }
      if (!!conversionResult.sourceUrl && !basicData.sourceUrl) {
        setBasicData((current) => ({
          ...current,
          sourceUrl: conversionResult.sourceUrl!,
        }));
      }
      (
        [
          'year',
          'language',
          'realBpm',
          'genre',
          'artist',
          'title',
          'volume',
          'previewStart',
          'previewEnd',
          'artistOrigin',
        ] as const
      ).forEach((property) => {
        if (!!conversionResult[property] && isEmptyValue(metadataEntity[property])) {
          setMetadataEntity((current) => ({
            ...current,
            [property]: conversionResult[property],
          }));
        }
      });
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [conversionResult]);

  const isBasicInfoCompleted = !!basicData.txtInput || isEdit;
  const isAuthorAndVidCompleted = !!currentVideoId;

  // A new song starts without a video, so there an empty field isn't an error yet
  const isVideoInvalid = !currentVideoId && (isEdit || !!authorAndVid.video.trim());

  // Steps can be jumped over when editing, so saving needs the video check as well
  const isNextStepAvailable = ['author-and-video', 'metadata'].includes(steps[currentStep])
    ? isAuthorAndVidCompleted
    : true;

  const { instrumentalVolume, ...metadata } = metadataEntity;
  const finalSong: Song = {
    ...editedSong!,
    ...metadata,
    instrumental: editedSong?.instrumental && {
      ...editedSong.instrumental,
      volume: instrumentalVolume ?? editedSong.instrumental.volume,
    },
    author: authorAndVid.author,
    authorUrl: authorAndVid.authorUrl,
    realBpm: +metadataEntity.realBpm,
    sourceUrl: basicData.sourceUrl,
    id: getSongId(metadataEntity),
  };

  const getAdminProcessingQueueRedirect = async (currentKey: string) => {
    const songs = prefetchedReviewSongs ?? (await listAdminReviewSongs(getAdminPassword()));

    return getNextAdminReviewSongProcessingUrl(songs, adminProcessingQueue!, currentKey);
  };

  const persistSong = async () => {
    if (adminReviewTarget) {
      if (isAdminProcessingQueue) {
        // Save in the background so the next song can be processed right away.
        void saveAdminReviewSongInBackground(adminReviewTarget, finalSong!);
        armVerificationAutoplay();
        const nextUrl = await getAdminProcessingQueueRedirect(adminReviewTarget.key);
        navigate(nextUrl);
        return;
      }

      await persistAdminReviewSong(adminReviewTarget, finalSong!);
      navigate('admin/');
      return;
    }

    if (redirect && !adminUnverifiedSongId) {
      // dont wait for the share to finish if redirect is set
      SongDao.store(finalSong!);
      shareSong(finalSong!.id);
      navigate(`${redirect}?previousSongId=${finalSong!.id}`);
      return;
    }

    await SongDao.store(finalSong!);
    await shareSong(finalSong!.id);

    navigate(`edit/list/`, { id: finalSong!.id, created: !isEdit ? 'true' : null, song: null });
  };

  const saveSong = async () => {
    setIsSaving(true);
    setSaveError(null);

    // No try/finally - React Compiler can't compile it and would skip this whole component
    await persistSong().catch((error: unknown) => {
      setSaveError(error instanceof Error ? error.message : 'Failed to save song');
    });
    setIsSaving(false);
  };

  const onNextStep = () => {
    // The shift+enter shortcut gets here even when the Next button is disabled
    if (!isNextStepAvailable) return;

    if (currentStep < steps.length - 1) {
      setCurrentStep((current) => current + 1);
    } else if (steps[currentStep] === 'metadata') {
      void saveSong();
    }
  };

  useHotkeys(
    'shift+enter',
    () => {
      onNextStep();
    },
    [onNextStep],
  );

  const isLastStep = steps.at(currentStep) === 'metadata';

  return (
    <StyledEngineProvider injectFirst>
      <div className="position-relative grid grid-cols-12 gap-4 px-1 pt-0 pb-10">
        <div className="col-span-12">
          {!isEdit && (
            <div className="mb-4">
              <Link to="menu/" asChild>
                <a>Return to the main menu</a>
              </Link>
            </div>
          )}
        </div>
        <div className="col-span-12 px-2 md:px-0 md:py-4">
          <Stepper activeStep={currentStep} nonLinear={isEdit}>
            <Step key={0} completed={isBasicInfoCompleted}>
              <StepButton
                color="inherit"
                {...errorStepProps(!!duplicateByName && 'duplicate')}
                onClick={() => setCurrentStep(0)}>
                <span className="hidden md:block">Basic Info</span>
              </StepButton>
            </Step>
            <Step key={1} completed={isAuthorAndVidCompleted}>
              <StepButton
                color="inherit"
                {...errorStepProps(isVideoInvalid ? 'invalid' : !!duplicateByVideo && 'duplicate')}
                onClick={() => setCurrentStep(1)}>
                <span className="hidden md:block">Author and video data</span>
              </StepButton>
            </Step>
            <Step key={2}>
              <StepButton color="inherit" onClick={() => setCurrentStep(2)}>
                <span className="hidden md:block">Sync lyrics to video</span>
              </StepButton>
            </Step>
            <Step key={3}>
              <StepButton color="inherit" onClick={() => setCurrentStep(3)}>
                <span className="hidden md:block">Fill song metadata</span>
              </StepButton>
            </Step>
          </Stepper>
        </div>
        <div className="col-span-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              onNextStep();
            }}>
            {steps.at(currentStep) === 'basic-data' && (
              <BasicData
                shouldAutoImport={!authorAndVid.video}
                isTxtRequired={!song}
                onAutoImport={(data) => setAuthorAndVid((current) => ({ ...current, ...data }))}
                onChange={setBasicData}
                data={basicData}
                finalSong={finalSong}
              />
            )}

            {steps.at(currentStep) === 'author-and-video' && (
              <AuthorAndVideo
                songArtist={conversionResult?.artist}
                songTitle={conversionResult?.title}
                onChange={setAuthorAndVid}
                data={authorAndVid}
              />
            )}

            {conversionResult && ( // Keep the component even if in different step so it preserves the state
              <SyncLyricsToVideo
                onChange={setEditedSong}
                data={conversionResult}
                visible={steps.at(currentStep) === 'sync'}
                autoplayFirstSection={autoplayFirstSection}
                autoAlign={autoAlign}
                isAutoAlignReverted={isAutoAlignReverted}
                onAutoAlignRevertedChange={setIsAutoAlignReverted}
              />
            )}

            {steps.at(currentStep) === 'metadata' && (
              <SongMetadata
                videoGap={editedSong?.videoGap}
                onChange={setMetadataEntity}
                data={metadataEntity}
                songArtist={conversionResult?.artist}
                videoId={conversionResult?.video ?? ''}
                instrumentalVideoId={isAdminUser() ? editedSong?.instrumental?.video : undefined}
                isAdminUnverifiedSong={!!adminUnverifiedSongId}
              />
            )}

            {possibleDuplicate && (
              <Alert severity="warning" data-test="possible-duplicate">
                <AlertTitle>Possible duplicate</AlertTitle>
                There is already a song with similar artist and/or name, or the same video:{' '}
                <b>
                  {possibleDuplicate.artist} - {possibleDuplicate.title}
                </b>
              </Alert>
            )}
            {isVideoInvalid && steps.at(currentStep) !== 'author-and-video' && (
              <Alert severity="error" data-test="invalid-video">
                <AlertTitle>Invalid video link</AlertTitle>
                The song needs a working YouTube link before it can be saved. Fix it in the second step.
              </Alert>
            )}
            {saveError && <Alert severity="error">{saveError}</Alert>}
            <div className="ml-autoitems-center fixed bottom-0 left-1/2 z-10 flex w-full max-w-[1260px] -translate-x-1/2 justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3 shadow-lg">
              <div className="flex w-full items-center justify-between">
                <Button
                  data-test="previous-button"
                  sx={{ align: 'right' }}
                  onClick={() => setCurrentStep((current) => current - 1)}
                  disabled={currentStep === 0}>
                  Previous
                </Button>
                {adminReviewTarget && <VerifiedSongsCounter />}
                {isLastStep ? (
                  <Button
                    data-test="save-button"
                    sx={{ align: 'right' }}
                    type="submit"
                    variant={'contained'}
                    disabled={isSaving || !isNextStepAvailable}>
                    {isSaving ? 'Saving...' : 'Save'}
                  </Button>
                ) : (
                  <Button
                    data-test="next-button"
                    sx={{ align: 'right' }}
                    variant={'contained'}
                    type="submit"
                    disabled={isSaving || !isNextStepAvailable || currentStep === steps.length - 1}>
                    Next
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </StyledEngineProvider>
  );
}
