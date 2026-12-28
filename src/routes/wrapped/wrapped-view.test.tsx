import { configure, fireEvent, render, screen } from '@testing-library/react';
import dayjs from 'dayjs';

import useKeyboardNav from '~/modules/hooks/use-keyboard-nav';

import { WrappedStats } from './stats/compute-wrapped';
import { WrappedView } from './wrapped-view';

vi.mock('~/modules/sound-manager', () => ({
  menuBack: { play: vi.fn() },
  menuEnter: { play: vi.fn() },
  menuNavigate: { play: vi.fn() },
}));

configure({ testIdAttribute: 'data-test' });

const stats: WrappedStats = {
  runs: 12,
  uniqueSongs: 10,
  uniqueSongsInGame: 10,
  minutes: 36,
  points: 12_000_000,
  nights: 3,
  streak: 1,
  months: [0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0],
  hours: Array.from({ length: 24 }, (_, hour) => (hour === 20 ? 12 : 0)),
  latest: { endedAt: dayjs('2026-06-13T21:00'), song: undefined },
  binge: null,
  artists: [],
  topSong: null,
  best: null,
  comeback: null,
  rivalry: null,
  era: null,
  languages: [],
  walkouts: null,
  archetype: { id: 'regular', name: 'Regular', description: '' } as unknown as WrappedStats['archetype'],
};

const props = {
  stats,
  catalogue: { songs: 8000, added: 3000 },
  still: false,
  onFinish: vi.fn(),
  onReplay: vi.fn(),
  onSing: vi.fn(),
  onExit: vi.fn(),
};

const currentSlide = () => screen.getByTestId('wrapped-page').dataset.slide;
/** The bar that times the current slide. There's none for a slide that waits for the viewer */
const clock = () =>
  [...document.querySelectorAll<HTMLElement>('[data-test="wrapped-page"] span[style]')].find((element) =>
    element.style.animation.includes('wrapped-progress'),
  );
const press = (key: string) => fireEvent.keyDown(document, { key, code: key });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('WrappedView', () => {
  it('moves on when the time of a slide runs out, up to the summary', () => {
    render(<WrappedView {...props} />);
    expect(currentSlide()).toBe('totals');

    fireEvent.animationEnd(clock()!);
    expect(currentSlide()).toBe('months');

    for (let slides = 0; clock() && slides < 20; slides++) fireEvent.animationEnd(clock()!);
    expect(currentSlide()).toBe('summary');
    expect(props.onFinish).toHaveBeenCalledOnce();
  });

  it('stops the time while paused, and starts the next slide playing', () => {
    render(<WrappedView {...props} />);
    expect(clock()?.style.animationPlayState).toBe('running');

    press('Enter');
    expect(clock()?.style.animationPlayState).toBe('paused');

    fireEvent.click(screen.getByTestId('wrapped-pause'));
    expect(clock()?.style.animationPlayState).toBe('running');

    press('Enter');
    press('ArrowRight');
    expect(currentSlide()).toBe('months');
    expect(clock()?.style.animationPlayState).toBe('running');
  });

  it('does not move on by itself when still', () => {
    render(<WrappedView {...props} still />);

    expect(clock()).toBeUndefined();
    expect(screen.queryByTestId('wrapped-pause')).toBeNull();
  });

  it('leaves the keyboard to a dialog on top of it', () => {
    const closeDialog = vi.fn();
    function Dialog() {
      useKeyboardNav({ exclusive: true, onBackspace: closeDialog });
      return null;
    }

    const { rerender } = render(
      <>
        <WrappedView {...props} />
        <Dialog />
      </>,
    );
    press('Backspace');
    press('ArrowRight');
    expect(closeDialog).toHaveBeenCalledOnce();
    expect(props.onExit).not.toHaveBeenCalled();
    expect(currentSlide()).toBe('totals');

    rerender(<WrappedView {...props} />);
    press('Backspace');
    expect(props.onExit).toHaveBeenCalledOnce();
  });
});
