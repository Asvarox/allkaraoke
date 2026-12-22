import { SongPreview } from '~/interfaces';
import { generateSongPreview } from '~/modules/utils/test-utils';
import {
  artistKey,
  isMoreTileId,
  mergeSegments,
  splitIntoArtistSections,
} from '~/routes/sing-a-song/song-selection/hooks/artist-sections';
import { SongGroup } from '~/routes/sing-a-song/song-selection/hooks/use-song-list';

const songsBy = (artist: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    generateSongPreview([], { artist, title: `${artist} ${i}`, id: `${artist}-${i}` }),
  );

const group = (name: string, songs: SongPreview[]): SongGroup => ({
  name,
  songs: songs.map((song, index) => ({ index, song, isPopular: false })),
});

describe('splitIntoArtistSections', () => {
  it('leaves a group without qualifying artists whole', () => {
    const songs = [...songsBy('Abba', 1), ...songsBy('Aqua', 3)];
    const groups = [group('A', songs)];

    const { segments } = splitIntoArtistSections(groups, songs, new Set(), 100);

    expect(segments).toEqual(groups);
  });

  it('groups all songs of an artist with many of them, with a separator only below', () => {
    const library = [...songsBy('Pink', 1), ...songsBy('Queen', 12), ...songsBy('Quiet Riot', 1)];
    const { segments } = splitIntoArtistSections([group('Q', library)], library, new Set(), 100);

    expect(segments.map((segment) => [segment.segment, segment.songs.length, !!segment.separatorBefore])).toEqual([
      ['letter', 1, false],
      ['artist', 12, false],
      ['plain', 1, true],
    ]);
    expect(segments.every((segment) => segment.name === 'Q')).toBe(true);
    expect(segments[1].moreTileId).toBeUndefined();
    expect(segments[1].artistSection).toMatchObject({ artist: 'Queen', catalogCount: 12, hiddenCount: 0 });
  });

  it('gives the letter its own segment when an artist section comes first', () => {
    const library = songsBy('Queen', 9);
    const { segments } = splitIntoArtistSections([group('Q', library)], library, new Set(), 100);

    expect(segments.map((segment) => [segment.segment, segment.songs.length])).toEqual([
      ['letter', 0],
      ['artist', 9],
    ]);
  });

  it('hides the library songs of an artist behind a tile until expanded', () => {
    const abba = songsBy('Abba', 5);
    const playlist = [...abba.slice(0, 2), ...songsBy('Aqua', 1)];
    const library = [...abba, ...playlist.slice(2)];

    const collapsed = splitIntoArtistSections([group('A', playlist)], library, new Set(), 100);
    const section = collapsed.segments[1];
    expect(section.songs).toHaveLength(2);
    expect(isMoreTileId(section.moreTileId!)).toBe(true);
    expect(section.artistSection).toMatchObject({ catalogCount: 5, hiddenCount: 3, firstRevealedSongId: 'Abba-2' });
    expect(collapsed.extraSongs).toEqual([]);

    const expanded = splitIntoArtistSections(
      [group('A', playlist)],
      library,
      new Set([section.artistSection!.key]),
      100,
    );
    expect(expanded.segments[1].moreTileId).toBeUndefined();
    expect(expanded.segments[1].songs.map((item) => [item.song.id, item.index])).toEqual([
      ['Abba-0', 0],
      ['Abba-1', 1],
      ['Abba-2', 100],
      ['Abba-3', 101],
      ['Abba-4', 102],
    ]);
    expect(expanded.extraSongs.map((song) => song.id)).toEqual(['Abba-2', 'Abba-3', 'Abba-4']);
  });

  it('shows a single library song instead of a tile', () => {
    const abba = songsBy('Abba', 3);
    const playlist = abba.slice(0, 2);

    const { segments, extraSongs } = splitIntoArtistSections([group('A', playlist)], abba, new Set(), 100);

    expect(segments[1].songs.map((item) => item.song.id)).toEqual(['Abba-0', 'Abba-1', 'Abba-2']);
    expect(segments[1].moreTileId).toBeUndefined();
    expect(extraSongs.map((song) => song.id)).toEqual(['Abba-2']);
  });

  it('puts no separator between neighbouring artist sections', () => {
    const library = [...songsBy('Queen', 9), ...songsBy('Quiet Riot', 9)];
    const { segments } = splitIntoArtistSections([group('Q', library)], library, new Set(), 100);

    expect(segments.map((segment) => [segment.segment, !!segment.separatorBefore])).toEqual([
      ['letter', false],
      ['artist', false],
      ['artist', false],
    ]);
  });

  it('gives indexes only to library songs that are shown', () => {
    const abba = songsBy('Abba', 4);
    const aqua = songsBy('Aqua', 3);
    const playlist = [...abba.slice(0, 2), ...aqua.slice(0, 2)];
    const { segments, extraSongs } = splitIntoArtistSections([group('A', playlist)], [...abba, ...aqua], new Set(), 4);

    expect(extraSongs.map((song) => song.id)).toEqual(['Aqua-2']);
    expect(segments.flatMap((segment) => segment.songs).find((item) => item.song.id === 'Aqua-2')?.index).toBe(4);
  });

  it('merges segments back into one group per letter, revealed songs included', () => {
    const abba = songsBy('Abba', 3);
    const playlist = [...songsBy('Ace', 1), ...abba.slice(0, 2)];
    const groups = [group('A', playlist), group('B', songsBy('Bon Jovi', 1))];
    const { segments } = splitIntoArtistSections(groups, [...playlist, ...abba], new Set(), 3);

    const merged = mergeSegments(segments);
    expect(merged.map((letter) => [letter.name, letter.songs.map((item) => item.song.id)])).toEqual([
      ['A', ['Ace-0', 'Abba-0', 'Abba-1', 'Abba-2']],
      ['B', ['Bon Jovi-0']],
    ]);
    expect(merged.every((letter) => letter.segment === undefined)).toBe(true);
  });

  it('treats spellings differing in case, accents or punctuation as one artist', () => {
    const playlist = [...songsBy('Dawid Podsiadło', 1), ...songsBy('dawid podsiadlo', 1)];
    const library = [...playlist, ...songsBy('Dawid Podsiadlo!', 1)];
    const { segments } = splitIntoArtistSections([group('D', playlist)], library, new Set(), 2);

    expect(segments[1].artistSection).toMatchObject({ artist: 'Dawid Podsiadło', catalogCount: 3 });
    expect(segments[1].songs).toHaveLength(3);
  });

  it('keeps artists apart whose names have no Latin spelling', () => {
    expect(artistKey('米津玄師')).not.toBe(artistKey('宇多田ヒカル'));
  });

  it.each([
    ['아이유 feat. Suga', '태연 feat. Suga'],
    ['DJ 太郎', 'DJ 花子'],
  ])('keeps %s and %s apart, whose names are only partly Latin', (a, b) => {
    expect(artistKey(a)).not.toBe(artistKey(b));
  });

  it('does not make a section out of a song that is on the list only temporarily', () => {
    const abba = songsBy('Abba', 5);
    const groups = [group('A', abba.slice(0, 2))];
    const { segments } = splitIntoArtistSections(groups, abba, new Set(), 100, { temporarySongId: 'Abba-1' });

    expect(segments).toEqual(groups);
  });

  it('keeps the tile once the temporary song is gone', () => {
    const abba = songsBy('Abba', 4);
    const withTemporary = splitIntoArtistSections([group('A', abba.slice(0, 3))], abba, new Set(), 100, {
      temporarySongId: 'Abba-2',
    });
    const without = splitIntoArtistSections([group('A', abba.slice(0, 2))], abba, new Set(), 100);

    expect(withTemporary.segments[1].moreTileId).toBeDefined();
    expect(withTemporary.segments[1].moreTileId).toBe(without.segments[1].moreTileId);
    expect(withTemporary.segments[1].artistSection).toMatchObject({ hiddenCount: 1, firstRevealedSongId: 'Abba-3' });
  });

  it('shows the temporary song once when it is the only extra', () => {
    const abba = songsBy('Abba', 3);
    const { segments, extraSongs } = splitIntoArtistSections([group('A', abba)], abba, new Set(), 100, {
      temporarySongId: 'Abba-2',
    });

    expect(segments[1].songs.map((item) => item.song.id)).toEqual(['Abba-0', 'Abba-1', 'Abba-2']);
    expect(segments[1].moreTileId).toBeUndefined();
    expect(extraSongs).toEqual([]);
  });

  it('counts songs outside the playlist rules in the catalog', () => {
    const catalog = songsBy('Abba', 30);
    const library = catalog.slice(0, 9);
    const { segments } = splitIntoArtistSections([group('A', library)], library, new Set(), 100, { catalog });

    expect(segments[1].artistSection).toMatchObject({ catalogCount: 30, hiddenCount: 0 });
  });

  it('marks popular songs among the extras', () => {
    const abba = songsBy('Abba', 3);
    const { segments } = splitIntoArtistSections([group('A', abba.slice(0, 2))], abba, new Set(), 100, {
      popularIds: new Set(['Abba-2']),
    });

    expect(segments[1].songs[2]).toMatchObject({ song: { id: 'Abba-2' }, isPopular: true });
  });

  it('keeps the tile ids on the merged letter', () => {
    const abba = songsBy('Abba', 5);
    const { segments } = splitIntoArtistSections([group('A', abba.slice(0, 2))], abba, new Set(), 100);

    expect(mergeSegments(segments)[0].moreTileIds).toEqual([segments[1].moreTileId]);
  });

  it('leaves the New group alone', () => {
    const library = songsBy('Queen', 10);
    const groups = [{ ...group('New', library), isNew: true }];

    expect(splitIntoArtistSections(groups, library, new Set(), 100).segments).toEqual(groups);
  });
});
