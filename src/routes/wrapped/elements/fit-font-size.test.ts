import fitFontSize from './fit-font-size';

describe('fitFontSize', () => {
  it('sizes one word by the width and the height of its card', () => {
    expect(fitFontSize('Dreams', { height: '40cqh' })).toBe('max(1rem, min(27.78cqw, (40cqh) / 1.15))');
  });

  it('offers a longer text more lines', () => {
    // "Marathon singer" is 15 characters in one line and 8 in two
    expect(fitFontSize('Marathon singer', { height: '40cqh' })).toBe(
      'max(1rem, min(11.11cqw, (40cqh) / 1.15), min(20.83cqw, (40cqh) / 2.30))',
    );
  });

  it('gives short values the size of a longer one', () => {
    expect(fitFontSize('4', { minLength: 10 })).toBe(fitFontSize('8,888,8888'));
  });
});
