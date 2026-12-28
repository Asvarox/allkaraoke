import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';

import storage from '~/modules/utils/storage';
import { WrappedPromptYearSetting } from '~/routes/settings/settings-state';
import { trackWrappedPromptAnswered, trackWrappedPromptShown } from '~/routes/wrapped/wrapped-analytics';

import WrappedPrompt from './wrapped-prompt';

vi.mock('~/routes/wrapped/wrapped-analytics', () => ({
  trackWrappedPromptShown: vi.fn(),
  trackWrappedPromptAnswered: vi.fn(),
}));
vi.mock('~/modules/sound-manager', () => ({
  menuBack: { play: vi.fn() },
  menuEnter: { play: vi.fn() },
  menuNavigate: { play: vi.fn() },
}));

configure({ testIdAttribute: 'data-test' });

const onOpenWrapped = vi.fn();
const prompt = (songsSung: number, blocked = false) => (
  <WrappedPrompt songsSung={songsSung} blocked={blocked} onOpenWrapped={onOpenWrapped} />
);
const queryPrompt = () => screen.queryByTestId('wrapped-prompt-modal');

beforeEach(() => {
  WrappedPromptYearSetting.set(null);
  vi.clearAllMocks();
});

describe('WrappedPrompt', () => {
  it('shows above 50 songs', () => {
    const { rerender } = render(prompt(50));
    expect(queryPrompt()).toBeNull();
    expect(trackWrappedPromptShown).not.toHaveBeenCalled();

    rerender(prompt(51));
    expect(queryPrompt()?.textContent).toContain('51 songs');
    expect(trackWrappedPromptShown).toHaveBeenCalledExactlyOnceWith(51);
  });

  it('shows once, answered or not', () => {
    render(prompt(51)).unmount();
    render(prompt(52));

    expect(queryPrompt()).toBeNull();
    expect(trackWrappedPromptShown).toHaveBeenCalledOnce();
  });

  it('shows with the browser refusing to store that it did', () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    vi.spyOn(storage.local, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    render(prompt(51)).unmount();
    expect(trackWrappedPromptShown).toHaveBeenCalledOnce();

    // Remembered at least until the page is closed
    render(prompt(51));
    expect(trackWrappedPromptShown).toHaveBeenCalledOnce();
  });

  it('waits for another dialog to close', () => {
    const { rerender } = render(prompt(51, true));
    expect(queryPrompt()).toBeNull();

    rerender(prompt(51));
    expect(queryPrompt()).not.toBeNull();
  });

  it('opens Wrapped', async () => {
    render(prompt(51));
    fireEvent.click(screen.getByTestId('wrapped-prompt-open'));

    expect(onOpenWrapped).toHaveBeenCalledOnce();
    expect(trackWrappedPromptAnswered).toHaveBeenCalledExactlyOnceWith(51, 'opened');
    await waitFor(() => expect(queryPrompt()).toBeNull());
  });

  it.each([
    ['the button', () => fireEvent.click(screen.getByTestId('wrapped-prompt-dismiss'))],
    ['Backspace', () => fireEvent.keyDown(document, { key: 'Backspace', code: 'Backspace' })],
  ])('can be dismissed with %s', async (_, dismiss) => {
    render(prompt(51));
    dismiss();
    // The dialog is still there for a moment as it fades out
    dismiss();

    expect(onOpenWrapped).not.toHaveBeenCalled();
    expect(trackWrappedPromptAnswered).toHaveBeenCalledExactlyOnceWith(51, 'dismissed');
    await waitFor(() => expect(queryPrompt()).toBeNull());
  });
});
