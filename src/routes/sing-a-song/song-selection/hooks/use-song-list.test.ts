import { groupSongsByLetter, sortByArtist } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';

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
    ['米津玄師 feat. X', '0-9'],
    ['DJ 太郎', 'D'],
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

describe('sortByArtist', () => {
  const sortArtists = (artists: string[]) => sortByArtist(artists.map((artist) => ({ artist }))).map((s) => s.artist);

  it('ignores accents, case and leading punctuation', () => {
    expect(sortArtists(['“Weird Al” Yankovic', 'Wham!', 'Walk The Moon', 'weezer'])).toEqual([
      'Walk The Moon',
      'weezer',
      '“Weird Al” Yankovic',
      'Wham!',
    ]);
    expect(sortArtists(['Lzzy', 'Łona', 'Lady Gaga'])).toEqual(['Lady Gaga', 'Łona', 'Lzzy']);
  });

  it('compares whole words', () => {
    expect(sortArtists(['Theory of a Deadman', 'The Who'])).toEqual(['The Who', 'Theory of a Deadman']);
  });

  it('keeps the spellings of one artist together', () => {
    expect(sortArtists(['Tina Turner', 'T.Love', 'T-Pain', 'T. Love'])).toEqual([
      'T.Love',
      'T. Love',
      'Tina Turner',
      'T-Pain',
    ]);
  });

  it('keeps the order of songs by one artist', () => {
    const songs = ['B', 'A', 'C'].map((title) => ({ artist: 'Abba', title }));

    expect(sortByArtist(songs)).toEqual(songs);
  });
});
