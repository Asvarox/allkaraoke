import { act, configure, fireEvent, render, screen } from '@testing-library/react';

import { NewYearHiddenSetting } from '~/modules/new-years-eve/new-year-hidden-setting';
import NewYearsEve from '~/modules/new-years-eve/new-years-eve';
import useFeatureFlag from '~/modules/utils/use-feature-flag';

vi.mock('~/modules/utils/use-feature-flag', () => ({ default: vi.fn(() => true) }));
// happy-dom has no visual viewport
vi.mock('~/modules/hooks/use-viewport-size', () => ({ default: () => ({ width: 1280, height: 720 }) }));

configure({ testIdAttribute: 'data-test' });

const setup = (now: Date) => {
  vi.setSystemTime(now);
  render(<NewYearsEve isSinging={false} />);
};
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('NewYearsEve', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    NewYearHiddenSetting.set(false);
    vi.mocked(useFeatureFlag).mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should count down every second', () => {
    setup(new Date(2026, 11, 31, 22, 0, 0));
    expect(screen.getByTestId('new-year-time-left')).toHaveTextContent('2:00:00');

    advance(1000);

    expect(screen.getByTestId('new-year-time-left')).toHaveTextContent('1:59:59');
    expect(screen.queryByTestId('new-year-fireworks')).not.toBeInTheDocument();
  });

  it('should show up on its own when the window starts', () => {
    setup(new Date(2026, 11, 31, 17, 59, 55));
    expect(screen.queryByTestId('new-year-countdown')).not.toBeInTheDocument();

    advance(10_000);

    expect(screen.getByTestId('new-year-countdown')).toBeInTheDocument();
  });

  it('should fire the fireworks for a minute from midnight and keep the wishes', () => {
    setup(new Date(2026, 11, 31, 23, 59, 58));
    expect(screen.queryByTestId('new-year-fireworks')).not.toBeInTheDocument();

    advance(2000);

    expect(screen.getByTestId('new-year-countdown')).toHaveTextContent('Happy New Year 2027!');
    expect(screen.getByTestId('new-year-fireworks')).toBeInTheDocument();

    advance(60_000);

    expect(screen.getByTestId('new-year-countdown')).toHaveTextContent('Happy New Year 2027!');
    expect(screen.queryByTestId('new-year-fireworks')).not.toBeInTheDocument();
  });

  it('should hide the message and the fireworks on click, and bring them back on another', () => {
    setup(new Date(2027, 0, 1));
    expect(screen.getByTestId('new-year-fireworks')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('new-year-countdown'));

    expect(screen.getByTestId('new-year-countdown')).not.toHaveTextContent('Happy New Year');
    expect(screen.queryByTestId('new-year-fireworks')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('new-year-countdown'));

    expect(screen.getByTestId('new-year-countdown')).toHaveTextContent('Happy New Year 2027!');
    expect(screen.getByTestId('new-year-fireworks')).toBeInTheDocument();
  });

  it('should show nothing when the feature flag is off', () => {
    vi.mocked(useFeatureFlag).mockReturnValue(false);
    setup(new Date(2027, 0, 1));

    expect(screen.queryByTestId('new-year-countdown')).not.toBeInTheDocument();
    expect(screen.queryByTestId('new-year-fireworks')).not.toBeInTheDocument();
  });
});
