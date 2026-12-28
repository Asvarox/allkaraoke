import { render } from '@testing-library/react';

import Fireworks from '~/modules/new-years-eve/fireworks';

const { open } = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('~/modules/new-years-eve/fireworks-show', () => ({
  default: class {
    open = open;
    resize = vi.fn();
    update = vi.fn();
    draw = vi.fn();
  },
}));
// happy-dom has no visual viewport
vi.mock('~/modules/hooks/use-viewport-size', () => ({ default: () => ({ width: 1280, height: 720 }) }));

describe('Fireworks', () => {
  beforeEach(() => {
    open.mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ setTransform: vi.fn() } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should open with a burst', () => {
    render(<Fireworks launching />);

    expect(open).toHaveBeenCalledOnce();
  });

  it('should not open when the show is already ending', () => {
    render(<Fireworks launching={false} />);

    expect(open).not.toHaveBeenCalled();
  });
});
