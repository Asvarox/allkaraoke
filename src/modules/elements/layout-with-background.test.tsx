import { act, configure, render, screen } from '@testing-library/react';

import { useBackground } from '~/modules/elements/background-context';
import LayoutWithBackgroundProvider from '~/modules/elements/layout-with-background';
import usePrefersReducedMotion from '~/modules/hooks/use-prefers-reduced-motion';

vi.mock('~/modules/hooks/use-prefers-reduced-motion', () => ({ default: vi.fn(() => false) }));
// happy-dom has no visual viewport
vi.mock('~/modules/hooks/use-viewport-size', () => ({ default: () => ({ width: 1280, height: 720 }) }));

configure({ testIdAttribute: 'data-test' });

const Screen = ({ isNewYear }: { isNewYear: boolean }) => {
  useBackground(true, isNewYear ? 'new-years-eve' : 'regular');
  return null;
};
const app = (isNewYear: boolean) => (
  <LayoutWithBackgroundProvider>
    <Screen isNewYear={isNewYear} />
  </LayoutWithBackgroundProvider>
);
const regularBackground = () => document.querySelector('[data-theme="regular"]');
const nextFrames = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)));

describe('LayoutWithBackgroundProvider', () => {
  it('should keep the regular background under a scene that is still entering', async () => {
    vi.mocked(usePrefersReducedMotion).mockReturnValue(false);
    const { rerender } = render(app(false));
    await nextFrames();

    rerender(app(true));

    expect(screen.getByTestId('new-year-background')).toBeInTheDocument();
    expect(regularBackground()).toBeInTheDocument();
  });

  it('should not bring the regular background back when animations get turned on during a scene', async () => {
    vi.mocked(usePrefersReducedMotion).mockReturnValue(true);
    const { rerender } = render(app(false));
    await nextFrames();
    rerender(app(true));
    expect(regularBackground()).not.toBeInTheDocument();

    vi.mocked(usePrefersReducedMotion).mockReturnValue(false);
    rerender(app(true));

    expect(screen.getByTestId('new-year-background')).toBeInTheDocument();
    expect(regularBackground()).not.toBeInTheDocument();
  });
});
