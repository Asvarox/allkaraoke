import { act, configure, render, screen } from '@testing-library/react';

import TowerClock from '~/modules/new-years-eve/background/tower-clock';

configure({ testIdAttribute: 'data-test' });

const expectHands = (hours: string, minutes: string) => {
  expect(screen.getByTestId('tower-clock-hours')).toHaveAttribute('transform', `rotate(${hours})`);
  expect(screen.getByTestId('tower-clock-minutes')).toHaveAttribute('transform', `rotate(${minutes})`);
};

describe('TowerClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should show the local time and move on every full minute', () => {
    vi.setSystemTime(new Date(2026, 11, 31, 21, 29, 45));
    render(
      <svg>
        <TowerClock x={0} y={0} />
      </svg>,
    );
    expectHands('284.5', '174');

    act(() => vi.advanceTimersByTime(14_000));
    expectHands('284.5', '174');

    act(() => vi.advanceTimersByTime(1000));
    expectHands('285', '180');
  });

  it('should point both hands up at midnight', () => {
    vi.setSystemTime(new Date(2027, 0, 1));
    render(
      <svg>
        <TowerClock x={0} y={0} />
      </svg>,
    );

    expectHands('0', '0');
  });
});
