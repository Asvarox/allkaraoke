import { NotesSection, Section, Song, SongPreview } from '~/interfaces';
import { generateSection, generateSongPreview } from '~/modules/utils/test-utils';

const part = {
  gap: 1000,
  bpm: 120,
  tracks: [{ sections: [generateSection(400, 4, 4) as NotesSection] }, { sections: [] as NotesSection[] }],
};

const load = async (catalogUrl: string, song: Partial<SongPreview>, response: unknown = part, instrumental = false) => {
  vi.resetModules();
  vi.stubEnv('VITE_APP_SONGS_URL', catalogUrl);
  const txt = '#ARTIST:a\n#TITLE:b\n#BPM:120\n#GAP:0\n: 0 4 1 Whole\nE';
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/unverified-song')) return Response.json({ sharedSongId: 'shared-a', songTxt: txt });
    return url.endsWith('.json') ? Response.json(response) : new Response(txt);
  });
  const { loadSongPreviewPart } = await import('./load-song');
  const preview = generateSongPreview([[generateSection(0, 4, 4)]], { bpm: 120 });

  return loadSongPreviewPart({ ...preview, id: 'song-a', ...song }, instrumental);
};
const notesOf = (sections: Section[]) => sections.flatMap((section) => ('notes' in section ? section.notes : []));
const firstNoteTime = ({ gap, bpm, bar, mergedTrack }: Song) =>
  gap + (notesOf(mergedTrack.sections)[0].start * 60_000) / bpm / bar;
const fetchedUrls = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('loadSongPreviewPart', () => {
  it('loads just the preview part, at the same time in the song', async () => {
    const song = (await load('https://songs.example.com', {}))!;

    expect(fetchedUrls()).toEqual(['https://songs.example.com/songs/song-a/preview.json']);
    // Beat 400, an eighth of a second each, after a second of gap
    expect(firstNoteTime(song)).toBeCloseTo(51_000);
  });

  it("follows the instrumental's timing", async () => {
    const instrumental = { video: 'instrumental', gap: 3000, videoGap: 0, volume: undefined, bpm: 60 };
    const song = (await load('https://songs.example.com', { instrumental }, part, true))!;

    expect(song.video).toBe('instrumental');
    // Beat 400, a quarter of a second each, after three seconds of gap
    expect(firstNoteTime(song)).toBeCloseTo(103_000);
  });

  it('keeps the lines of both singers of a duet', async () => {
    const duet = {
      ...part,
      tracks: [{ sections: [generateSection(400, 4, 4)] }, { sections: [generateSection(420, 4, 4)] }],
    };
    const song = (await load('https://songs.example.com', {}, duet))!;

    expect(song.tracks.map(({ sections }) => notesOf(sections).length)).toEqual([4, 4]);
    expect(notesOf(song.mergedTrack.sections)).toHaveLength(8);
  });

  it('is empty when nothing is sung during the preview', async () => {
    const silent = { ...part, tracks: [{ sections: [] }] };

    expect(await load('https://songs.example.com', {}, silent)).toBeNull();
  });

  it('loads the whole song when no catalog is configured', async () => {
    await load('', {});

    expect(fetchedUrls()).toEqual(['/songs/song-a.txt']);
  });

  it('does not ask the catalog for the preview of a local song', async () => {
    await load('https://songs.example.com', { local: true });

    expect(fetchedUrls()).not.toContain('https://songs.example.com/songs/song-a/preview.json');
  });

  it('loads an unverified song whole, from where it was shared', async () => {
    const song = await load('https://songs.example.com', { sourceType: 'unverified', sharedSongId: 'shared-a' });

    expect(fetchedUrls()).toEqual([expect.stringContaining('/unverified-song?id=shared-a')]);
    expect(song).toMatchObject({ isUnverifiedSong: true, sharedSongId: 'shared-a' });
  });
});
