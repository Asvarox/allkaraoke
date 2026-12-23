import type { SongAutoAlignment } from '../src/modules/songs/unverified-songs/types';
import { UnverifiedSongRecord } from './unverified-songs-store';

export const generateUnverifiedSongRecord = (overrides: Partial<UnverifiedSongRecord> = {}): UnverifiedSongRecord => ({
  sharedSongId: 'song-1',
  songId: 'song-1',
  songTxt: '#TITLE:Song\nE',
  artist: 'Artist',
  title: 'Title',
  language: ['English'],
  videoId: 'koBUXESJZ8g',
  validatedAt: 1,
  firstSeenAt: overrides.firstSeenAt ?? 1,
  updated: overrides.updated ?? 1,
  lastSeenAt: 1,
  sourceUserId: 'user-1',
  sourceEventAt: 1,
  ...overrides,
});

export const generateAutoAlignment = (overrides: Partial<SongAutoAlignment> = {}): SongAutoAlignment => ({
  version: '1',
  verdict: 'shift',
  checkedAt: 5,
  submitted: { bpm: 300, firstNoteMs: 1000, lastNoteMs: 60000 },
  aligned: { bpm: 300, firstNoteMs: 1200, lastNoteMs: 60200 },
  ...overrides,
});
