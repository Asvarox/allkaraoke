import { act, renderHook, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';

import SongsService from '~/modules/songs/songs-service';
import { getAllStats, SongStats } from '~/modules/songs/stats/common';
import { fixStoredMergedTrackScores } from '~/modules/songs/stats/merged-track-score-fix';

import { useWrapped, useWrappedOffer } from './use-wrapped';
import useWrappedEnabled from './use-wrapped-enabled';

vi.mock('~/modules/songs/songs-service', () => ({ default: { getIndex: vi.fn() } }));
vi.mock('~/modules/songs/stats/common', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAllStats: vi.fn(),
}));
vi.mock('~/modules/songs/stats/merged-track-score-fix', () => ({ fixStoredMergedTrackScores: vi.fn() }));
vi.mock('./use-wrapped-enabled', () => ({ default: vi.fn() }));

const sungSongs = (count: number) => ({
  song: {
    plays: count,
    scores: Array.from({ length: count }, (_, index) => ({
      setup: {
        id: String(index),
        players: [],
        mode: 'DUEL',
        tolerance: 2,
      } as unknown as SongStats['scores'][0]['setup'],
      scores: [{ name: 'Alex', score: 1_000_000 }],
      date: dayjs('2026-06-13T20:00').add(index, 'hour').toISOString(),
      progress: 1,
    })),
  },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T18:00:00') });
  vi.mocked(getAllStats).mockReset().mockResolvedValue(sungSongs(10));
  vi.mocked(SongsService.getIndex).mockReset().mockResolvedValue([]);
  vi.mocked(fixStoredMergedTrackScores).mockReset().mockResolvedValue(undefined);
  vi.mocked(useWrappedEnabled).mockReset().mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useWrappedOffer', () => {
  /** What the menu ends up with once the history is read, and not what it starts with */
  const settledOffer = async (count: number) => {
    vi.mocked(getAllStats).mockResolvedValue(sungSongs(count));
    const { result } = renderHook(() => useWrappedOffer());
    await waitFor(() => expect(result.current.songsSung).toBe(count));
    return result.current;
  };

  it('is there from 10 songs up', async () => {
    expect((await settledOffer(9)).isAvailable).toBe(false);
    expect((await settledOffer(10)).isAvailable).toBe(true);
  });

  it('counts once the runs of merged songs are in one place', async () => {
    let finishCorrection = () => {};
    vi.mocked(fixStoredMergedTrackScores).mockReturnValue(new Promise((resolve) => (finishCorrection = resolve)));

    const { result } = renderHook(() => useWrappedOffer());
    await Promise.resolve();
    expect(getAllStats).not.toHaveBeenCalled();

    finishCorrection();
    await waitFor(() => expect(result.current.isAvailable).toBe(true));
  });

  it('counts what there is when the correction stalls', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-15T18:00:00') });
    vi.mocked(fixStoredMergedTrackScores).mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useWrappedOffer());
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    expect(result.current.isAvailable).toBe(true);
  });

  it.each([
    ['before December', '2026-11-30T18:00:00'],
    ['after January', '2027-02-01T18:00:00'],
  ])('does not read the history %s', (_, today) => {
    vi.setSystemTime(new Date(today));
    const { result } = renderHook(() => useWrappedOffer());

    expect(result.current.isAvailable).toBe(false);
    expect(getAllStats).not.toHaveBeenCalled();
  });

  it.each([false, undefined])('does not read the history with the feature %s', (isEnabled) => {
    vi.mocked(useWrappedEnabled).mockReturnValue(isEnabled);
    const { result } = renderHook(() => useWrappedOffer());

    expect(result.current.isAvailable).toBe(false);
    expect(getAllStats).not.toHaveBeenCalled();
  });
});

describe('useWrapped', () => {
  it('waits for the scores to be corrected before reading them', async () => {
    let finishCorrection = () => {};
    vi.mocked(fixStoredMergedTrackScores).mockReturnValue(new Promise((resolve) => (finishCorrection = resolve)));

    const { result } = renderHook(() => useWrapped());
    await Promise.resolve();
    expect(getAllStats).not.toHaveBeenCalled();

    finishCorrection();
    await waitFor(() => expect(result.current.stats?.runs).toBe(10));
  });

  it('fails when the correction stalls, and can try again', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-15T18:00:00') });
    vi.mocked(fixStoredMergedTrackScores).mockReturnValueOnce(new Promise(() => {}));

    const { result } = renderHook(() => useWrapped());
    await act(() => vi.advanceTimersByTimeAsync(14_000));
    expect(result.current.loading).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.error).toBeDefined();
    expect(getAllStats).not.toHaveBeenCalled();

    result.current.retry();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.stats?.runs).toBe(10);
  });

  it('still counts without the library', async () => {
    vi.mocked(SongsService.getIndex).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useWrapped());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.error).toBeUndefined();
    expect(result.current.stats?.runs).toBe(10);
  });

  it('tells a failed read from too little sung, and can try again', async () => {
    vi.mocked(getAllStats).mockRejectedValueOnce(new Error('blocked'));

    const { result } = renderHook(() => useWrapped());
    await waitFor(() => expect(result.current.error).toBeDefined());

    result.current.retry();
    await waitFor(() => expect(result.current.stats?.runs).toBe(10));
    expect(result.current.error).toBeUndefined();
  });
});
