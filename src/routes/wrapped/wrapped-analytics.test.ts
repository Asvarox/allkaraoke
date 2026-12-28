import posthog from 'posthog-js';

import {
  trackWrappedFinished,
  trackWrappedPromptAnswered,
  trackWrappedPromptShown,
  trackWrappedStarted,
} from './wrapped-analytics';

vi.mock('posthog-js', () => ({ default: { capture: vi.fn() } }));

const captured = (event: string) =>
  vi
    .mocked(posthog.capture)
    .mock.calls.filter(([name]) => name === event)
    .map(([, properties]) => properties);

beforeEach(() => {
  vi.useFakeTimers();
  // A watch left over from the previous test
  trackWrappedFinished();
  vi.mocked(posthog.capture).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('wrapped analytics', () => {
  it('sends the start, and the finish with how long it took', () => {
    trackWrappedStarted(42);
    vi.advanceTimersByTime(90_000);
    trackWrappedFinished();

    expect(captured('wrappedStarted')).toEqual([{ songsSung: 42, rewatch: false }]);
    expect(captured('wrappedFinished')).toEqual([{ songsSung: 42, rewatch: false, seconds: 90 }]);
  });

  it('sends one finish per start', () => {
    trackWrappedStarted(42);
    trackWrappedFinished();
    trackWrappedFinished();
    expect(captured('wrappedFinished')).toHaveLength(1);

    trackWrappedStarted(42, { rewatch: true });
    trackWrappedFinished();
    expect(captured('wrappedFinished')).toHaveLength(2);
    expect(captured('wrappedFinished')[1]).toMatchObject({ rewatch: true });
  });

  it('sends the prompt and what was done with it', () => {
    trackWrappedPromptShown(51);
    trackWrappedPromptAnswered(51, 'opened');

    expect(captured('wrappedPromptShown')).toEqual([{ songsSung: 51 }]);
    expect(captured('wrappedPromptAnswered')).toEqual([{ songsSung: 51, answer: 'opened' }]);
  });

  it('sends no finish without a start', () => {
    trackWrappedFinished();
    expect(captured('wrappedFinished')).toHaveLength(0);
  });
});
