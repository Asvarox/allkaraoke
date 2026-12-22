import { groupSongsByLetter } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';

describe('groupSongsByLetter', () => {
  it.each([
    ['Metallica', 'M'],
    ['dawid podsiadlo', 'D'],
    ['Łona', 'L'],
    ['Świetliki', 'S'],
    ['Édith Piaf', 'E'],
    ['31 Minutos', '0-9'],
    ['(G)I-DLE', 'G'],
    ['“Weird Al” Yankovic', 'W'],
    ['★N Sync', 'N'],
    ['米津玄師', '0-9'],
  ])('puts %s under %s', (artist, name) => {
    expect(groupSongsByLetter({ artist })).toEqual({ name });
  });

  it.each([
    ['Łona', 'Lona'],
    ['(G)I-DLE', 'G I-DLE'],
  ])('keeps the spellings %s and %s under one letter', (a, b) => {
    expect(groupSongsByLetter({ artist: a })).toEqual(groupSongsByLetter({ artist: b }));
  });
});
