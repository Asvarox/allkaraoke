import { Note, Section, Song } from '~/interfaces';
import convertTxtToSong, { getVideoId, txtTypesMap } from '~/modules/songs/utils/convert-txt-to-song';
import isNotesSection from '~/modules/songs/utils/is-notes-section';
import { generateNote } from '~/modules/utils/test-utils';

const notesToText = (notes: Note[]) =>
  notes.map((note) => `${txtTypesMap[note.type]} ${note.start} ${note.length} ${note.pitch} ${note.lyrics}`).join('\n');

const generateSongTxt = (trackSections: Section[][], data: Partial<Song> = {}, unknownProps: string[] = []) => {
  const lines: string[] = [];
  trackSections.forEach(([first, ...sections]) => {
    if (!isNotesSection(first)) throw Error(`first section must contain notes, got ${JSON.stringify(first)}`);

    lines.push(notesToText(first.notes));
    sections.forEach((section) =>
      lines.push(
        isNotesSection(section)
          ? `- ${section.start}\n${notesToText(section.notes)}`
          : `- ${section.start} ${section.end}`,
      ),
    );
  });

  return `
#ID:${data?.id ?? 'IdTest'}
#ALLKARAOKE_SID:${data?.shortId ?? 1}
#ARTIST:${data?.artist ?? 'ArtistTest'}
#TITLE:${data?.title ?? 'TitleTest'}
#BPM:${data?.bpm ?? '60'}
#LANGUAGE:${data?.language ?? 'language'}
#GAP:${data?.gap ?? '0'}
${data?.video ? `#VIDEO:${data?.video}\n` : ''}
${unknownProps.join('\n')}
${lines.join('\n')}
E`;
};

const videoUrl = 'https://www.youtube.com/watch?v=videoUrl';
const videoId = '12345678901';
const sourceUrl = 'sourceUrl';
const author = 'author';
const authorUrl = 'authorUrl';

const songStub = {
  sourceUrl,
  author,
  authorUrl,
  artist: 'ArtistTest',
  title: 'TitleTest',
  id: 'IdTest',
  shortId: 1,
  language: ['language'],
  bpm: 60,
  bar: 4,
  gap: 0,
  video: expect.anything(),
  mergedTrack: expect.anything(),
  unsupportedProps: [],
} satisfies Partial<Song>;

describe('convertTxtToSong', () => {
  it('should convert single track', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];

    const inputSongTxt = generateSongTxt([sections]);

    const expectedSong: Song = {
      ...songStub,
      tracks: [{ sections, changes: expect.anything() }],
      video: 'videoUrl',
    } as unknown as Song;

    expect(convertTxtToSong(inputSongTxt, videoUrl, author, authorUrl, sourceUrl)).toEqual(expectedSong);
  });

  it('should fall back to 0 gap when #GAP is malformed', () => {
    const sections: Section[] = [{ start: 0, type: 'notes', notes: [generateNote(0)] }];
    const txt = generateSongTxt([sections]).replace(/#GAP:.*/, '#GAP:abc');

    expect(txt).toContain('#GAP:abc');
    expect(convertTxtToSong(txt, videoUrl, author, authorUrl, sourceUrl).gap).toBe(0);
  });

  it.each([
    ['Love Songs, Movie, 80s', ['Love Songs', 'Movie', '80s']],
    ['Party,Club , ,Dancefloor\r', ['Party', 'Club', 'Dancefloor']],
    ['', undefined],
  ])('should parse #TAGS:%s', (value, expected) => {
    const txt = `#TAGS:${value}\n${generateSongTxt([[{ start: 0, type: 'notes', notes: [generateNote(0)] }]])}`;

    expect(convertTxtToSong(txt).tags).toEqual(expected);
  });

  describe('multitrack', function () {
    it('should convert double track', () => {
      const sections: Section[] = [
        { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
        { start: 15, type: 'notes', notes: [generateNote(17), generateNote(20)] },
      ];
      const unknownProps = ['#SOMEPROP: some value', '#SOMEPROP2: some value2'];

      const inputSongTxt = generateSongTxt([sections, sections], {}, unknownProps);

      const changes = expect.anything();
      const expectedSong: Song = {
        ...songStub,
        tracks: [
          { sections, changes },
          { sections, changes },
        ],
        unsupportedProps: unknownProps,
      } as unknown as Song;

      expect(convertTxtToSong(inputSongTxt, videoUrl, author, authorUrl, sourceUrl).tracks).toEqual(
        expectedSong.tracks,
      );
    });

    it('should avoid splitting tracks if notes overlap with heuristics', () => {
      const sections: Section[] = [
        { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
        { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
        { start: 8, type: 'notes', notes: [generateNote(10), generateNote(13)] },
      ];

      const inputSongTxt = generateSongTxt([sections]);

      const expectedSong: Song = {
        ...songStub,
        tracks: [{ sections, changes: expect.anything() }],
        video: videoId,
      } as unknown as Song;
      const result = convertTxtToSong(inputSongTxt, videoId, author, authorUrl, sourceUrl);

      expect(result.tracks).toHaveLength(1);
      expect(result.tracks).toEqual(expectedSong.tracks);
    });
  });

  describe('video link', () => {
    const txt = generateSongTxt([[{ start: 0, type: 'notes', notes: [generateNote(0)] }]], { video: 'v=fromTheTxt1' });

    it.each([
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=abc123',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'youtube.com/watch?v=dQw4w9WgXcQ',
      'youtu.be/dQw4w9WgXcQ',
      'dQw4w9WgXcQ',
    ])('should take the video from %s', (link) => {
      expect(convertTxtToSong(txt, link).video).toEqual('dQw4w9WgXcQ');
    });

    it.each(['not a url', 'https://www.youtube.com/', 'https://vimeo.com/123'])(
      'should leave the video empty for %s',
      (link) => {
        expect(convertTxtToSong(txt, link).video).toEqual('');
      },
    );

    it("should keep the txt's video when there is no link", () => {
      expect(convertTxtToSong(txt, '').video).toEqual('fromTheTxt1');
    });
  });

  it('should convert usdb.animux.de proper video format', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    const parsed = convertTxtToSong(
      generateSongTxt([sections], {
        video: 'v=QzkK3ZtI9SU,co=woman-in-chains-527f82543d19d.jpg,bg=tears-for-fears-629b760b75972.jpg',
      }),
    );

    expect(parsed.video).toEqual('QzkK3ZtI9SU');
  });

  it('should convert usdb.animux.de proper video format with just the video id ', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    const parsed = convertTxtToSong(
      generateSongTxt([sections], {
        video: 'v=QzkK3ZtI9SU',
      }),
    );
    expect(parsed.video).toEqual('QzkK3ZtI9SU');
  });

  it('should ignore usdb.animux.de invalid video format', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    const parsed = convertTxtToSong(
      generateSongTxt([sections], {
        video: "Sia - Santa's Coming For Us.mp4",
      }),
    );

    expect(parsed.video).toEqual('');
  });

  it('should allow overriding the video', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    const parsed = convertTxtToSong(
      generateSongTxt([sections], {
        video: 'v=QzkK3ZtI9SU',
      }),
      videoUrl,
    );

    expect(parsed.video).toEqual('videoUrl');
  });

  describe('#AUDIOURL and #VIDEOURL', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    // Since there are quite a few properties where the video can come from (ALLKARAOKE_VIDEOID, AUDIOURL, VIDEOURL, VIDEO...)
    // the original source can get lost - to not "break" the txt, we should keep the fields in unsupportedProps
    it('should put AUDIOURL and VIDEOURL to unsupported', () => {
      const parsed = convertTxtToSong(
        generateSongTxt([sections], {}, [
          '#VIDEOURL:https://www.youtube.com/watch?v=videoUrl',
          '#AUDIOURL:https://www.youtube.com/watch?v=audioUrl',
        ]),
      );

      expect(parsed.unsupportedProps).toEqual([
        '#VIDEOURL:https://www.youtube.com/watch?v=videoUrl',
        '#AUDIOURL:https://www.youtube.com/watch?v=audioUrl',
      ]);
    });
    it('should use AUDIOURL over VIDEOURL (audio is more likely to be in sync with the lyrics)', () => {
      const parsed = convertTxtToSong(
        generateSongTxt([sections], {}, [
          '#VIDEOURL:https://www.youtube.com/watch?v=videoUrl',
          '#AUDIOURL:https://www.youtube.com/watch?v=audioUrl',
        ]),
      );

      expect(parsed.video).toEqual('audioUrl');
    });
    it('should ignore non-youtube links', () => {
      const parsed = convertTxtToSong(
        generateSongTxt([sections], {}, [
          '#VIDEOURL:https://www.youtube.com/watch?v=videoUrl',
          '#AUDIOURL:https://not.youtube.com/watch?v=audioUrl',
        ]),
      );

      expect(parsed.video).toEqual('videoUrl');
    });
    it('should use ALLKARAOKE_VIDEOID over AUDIOURL', () => {
      const parsed = convertTxtToSong(
        generateSongTxt([sections], {}, [
          '#ALLKARAOKE_VIDEOID:videoUrl',
          '#AUDIOURL:https://www.youtube.com/watch?v=audioUrl',
        ]),
      );

      expect(parsed.video).toEqual('videoUrl');
    });
  });

  describe('deprecated properties support', () => {
    const sections: Section[] = [
      { start: 0, type: 'notes', notes: [generateNote(0), generateNote(1)] },
      { start: 5, type: 'notes', notes: [generateNote(7), generateNote(10)] },
    ];
    it('should properly handle parsing #TRACKNAMES', () => {
      const data = ['#TRACKNAMES:["Tenacious D","Devil","Combined"]'];

      const parsed = convertTxtToSong(generateSongTxt([sections, sections, sections], {}, data));

      expect(parsed.tracks[0].name).toEqual('Tenacious D');
      expect(parsed.tracks[1].name).toEqual('Devil');
      expect(parsed.tracks[2].name).toEqual('Combined');
    });
    it('should properly handle parsing #VIDEOID', () => {
      const data = ['#VIDEOID:QzkK3ZtI9SU'];

      const parsed = convertTxtToSong(generateSongTxt([sections], {}, data));

      expect(parsed.video).toEqual('QzkK3ZtI9SU');
    });
  });

  it('should properly parse the song with empty notes section', () => {
    const text = `#ARTIST:French Test
#TITLE:Croissant
#BPM:350
#YEAR:1994
#LANGUAGE:French
#GAP:1000
#EDITION:Halloween
#ALLKARAOKE_ID:e2e-croissant-french-1994
#VIDEO:v=koBUXESJZ8g
: 15 2 -3 It
- 581
: 596
E`;

    const parsed = convertTxtToSong(text);
    expect(parsed.tracks[0].sections).toHaveLength(1);
  });
});

describe('getVideoId', () => {
  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?si=abc123',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://youtube.com/shorts/dQw4w9WgXcQ?feature=share',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    'https://www.youtube.com/live/dQw4w9WgXcQ',
    'youtu.be/dQw4w9WgXcQ',
    'm.youtube.com/watch?v=dQw4w9WgXcQ',
    '  https://youtu.be/dQw4w9WgXcQ  ',
    'dQw4w9WgXcQ',
  ])('extracts the ID from %s', (url) => {
    expect(getVideoId(url)).toEqual('dQw4w9WgXcQ');
  });

  it.each([
    '',
    'not a url',
    'https://not.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/',
    // What the editor shows for songs saved back when unreadable links were stored as the ID
    'https://www.youtube.com/watch?v=Invalid link',
  ])('returns null for %s', (url) => {
    expect(getVideoId(url)).toBeNull();
  });
});
