import { act, renderHook } from '@testing-library/react';
import posthog from 'posthog-js';

import useFeatureFlag from '~/modules/utils/use-feature-flag';

import useWrappedEnabled from './use-wrapped-enabled';

vi.mock('posthog-js', () => ({ default: { onFeatureFlags: vi.fn() } }));
vi.mock('~/modules/utils/use-feature-flag', () => ({ default: vi.fn() }));

let loadFlags = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(useFeatureFlag).mockReset().mockReturnValue(false);
  vi.mocked(posthog.onFeatureFlags).mockImplementation((callback) => {
    loadFlags = () => callback([], {});
    return () => {};
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useWrappedEnabled', () => {
  it('is undecided until the flags load', () => {
    const { result } = renderHook(() => useWrappedEnabled());
    expect(result.current).toBeUndefined();

    act(() => loadFlags());
    expect(result.current).toBe(false);
  });

  it('is on as soon as the flag is', () => {
    vi.mocked(useFeatureFlag).mockReturnValue(true);
    expect(renderHook(() => useWrappedEnabled()).result.current).toBe(true);
  });

  it('gives up when the flags never load', () => {
    const { result } = renderHook(() => useWrappedEnabled());

    act(() => vi.advanceTimersByTime(3_000));
    expect(result.current).toBe(false);
  });
});
