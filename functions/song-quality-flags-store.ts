import { getSongVersionKey, SongVersion } from '../src/modules/songs/song-version';

export const SONG_QUALITY_ISSUES = ['not-in-sync', 'too-loud', 'too-quiet', 'duration-shift', 'missing-video'] as const;

export type SongQualityIssue = (typeof SONG_QUALITY_ISSUES)[number];

/** Raised by local scripts run by hand (duration-shift, missing-video checks), not by player reports */
const SCRIPT_ISSUES: SongQualityIssue[] = ['duration-shift', 'missing-video'];

const isScriptIssue = (issue: SongQualityIssue) => SCRIPT_ISSUES.includes(issue);

/** Set by the local duration-shift script: the YouTube video changed length and it couldn't be fixed automatically */
export interface DurationShiftDetails {
  previousDuration: number;
  currentDuration: number;
  /** Offset of the new video vs the old one (s), null when no consistent offset was found */
  offset: number | null;
  detectedAt: number;
  note?: string;
}

export interface SongQualityFlag {
  songId: string;
  /** Missing means the original */
  version?: SongVersion;
  artist: string;
  title: string;
  language: string[];
  /** The flagged version's video */
  videoId: string;
  issues: SongQualityIssue[];
  /** Distinct players who reported each issue */
  reportCounts: Partial<Record<SongQualityIssue, number>>;
  /** Distinct players of the current version, 0 when unknown */
  players: number;
  durationShift?: DurationShiftDetails;
}

export interface SongQualityFlagsDocument {
  generatedAt: number;
  songs: SongQualityFlag[];
}

/** When each flag's reports were last dismissed (ms), by flag key. The weekly job ignores reports made before that. */
export type SongQualityDismissals = Record<string, number>;

const SONG_QUALITY_FLAGS_KEY = 'song-quality-flags';
// Holds every script flag - the name predates the missing-video check
const SCRIPT_FLAGS_KEY = 'song-duration-shift-flags';
const SONG_QUALITY_DISMISSALS_KEY = 'song-quality-dismissals';
// Older dismissals no longer matter - the weekly job only looks this far back
const DISMISSAL_RETENTION_MS = 200 * 24 * 60 * 60 * 1000;

const getFlagKey = (flag: Pick<SongQualityFlag, 'songId' | 'version'>) => getSongVersionKey(flag.songId, flag.version);

const isSongQualityIssue = (value: unknown): value is SongQualityIssue =>
  SONG_QUALITY_ISSUES.includes(value as SongQualityIssue);

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const normalizeDurationShift = (payload: unknown): DurationShiftDetails | undefined => {
  if (!payload || typeof payload !== 'object') return undefined;

  const details = payload as Partial<DurationShiftDetails>;
  if (!isFiniteNumber(details.previousDuration) || !isFiniteNumber(details.currentDuration)) return undefined;

  return {
    previousDuration: details.previousDuration,
    currentDuration: details.currentDuration,
    offset: isFiniteNumber(details.offset) ? details.offset : null,
    detectedAt: isFiniteNumber(details.detectedAt) ? details.detectedAt : 0,
    ...(typeof details.note === 'string' && details.note ? { note: details.note } : {}),
  };
};

export const normalizeSongQualityFlag = (payload: unknown): SongQualityFlag | null => {
  if (!payload || typeof payload !== 'object') return null;

  const flag = payload as Partial<SongQualityFlag>;
  if (typeof flag.songId !== 'string' || !flag.songId || !Array.isArray(flag.issues)) return null;
  if (typeof flag.artist !== 'string' || typeof flag.title !== 'string') return null;

  const issues = [...new Set(flag.issues.filter(isSongQualityIssue))];
  if (!issues.length) return null;

  const reportCounts: SongQualityFlag['reportCounts'] = {};
  for (const issue of issues) {
    const count = flag.reportCounts?.[issue];
    if (typeof count === 'number' && Number.isFinite(count)) reportCounts[issue] = count;
  }

  const durationShift = issues.includes('duration-shift') ? normalizeDurationShift(flag.durationShift) : undefined;

  return {
    songId: flag.songId,
    ...(flag.version === 'instrumental' ? { version: 'instrumental' as const } : {}),
    artist: flag.artist,
    title: flag.title,
    language: Array.isArray(flag.language) ? flag.language.filter((lang) => typeof lang === 'string') : [],
    videoId: typeof flag.videoId === 'string' ? flag.videoId : '',
    issues,
    reportCounts,
    players: typeof flag.players === 'number' && Number.isFinite(flag.players) ? flag.players : 0,
    ...(durationShift ? { durationShift } : {}),
  };
};

const normalizeFlags = (songs: unknown[] | undefined) =>
  (songs ?? []).flatMap((flag) => {
    const normalized = normalizeSongQualityFlag(flag);
    return normalized ? [normalized] : [];
  });

const getReportFlags = async (kvNamespace: KVNamespace) => {
  const stored = await kvNamespace.get<SongQualityFlagsDocument>(SONG_QUALITY_FLAGS_KEY, 'json');

  return { generatedAt: stored?.generatedAt ?? 0, songs: normalizeFlags(stored?.songs) };
};

const getScriptFlags = async (kvNamespace: KVNamespace) =>
  normalizeFlags((await kvNamespace.get<SongQualityFlag[]>(SCRIPT_FLAGS_KEY, 'json')) ?? undefined);

/** Player-report flags (weekly job) and script flags (local scripts) live under separate keys, so their
 * writers never overwrite each other. Merged per song here, the report flag's metadata wins. */
export const getSongQualityFlags = async (kvNamespace: KVNamespace): Promise<SongQualityFlagsDocument> => {
  const [reports, scriptFlags] = await Promise.all([getReportFlags(kvNamespace), getScriptFlags(kvNamespace)]);
  const merged = new Map(reports.songs.map((flag) => [getFlagKey(flag), flag]));

  for (const flag of scriptFlags) {
    const reportFlag = merged.get(getFlagKey(flag));
    merged.set(
      getFlagKey(flag),
      reportFlag
        ? {
            ...reportFlag,
            issues: [...new Set([...reportFlag.issues, ...flag.issues])],
            ...(flag.durationShift ? { durationShift: flag.durationShift } : {}),
          }
        : flag,
    );
  }

  return { generatedAt: reports.generatedAt, songs: [...merged.values()] };
};

/** Replaces the player-report flags (weekly job). Script flags are stored apart and stay. */
export const replaceSongQualityFlags = async (kvNamespace: KVNamespace, songs: SongQualityFlag[]) => {
  const reportFlags = songs.flatMap((flag) => {
    const issues = flag.issues.filter((issue) => !isScriptIssue(issue));
    return issues.length ? [{ ...flag, issues, durationShift: undefined }] : [];
  });
  const document: SongQualityFlagsDocument = { generatedAt: Date.now(), songs: reportFlags };
  await kvNamespace.put(SONG_QUALITY_FLAGS_KEY, JSON.stringify(document));
};

/** Adds script flags (local scripts, run by hand - nothing else writes this key). A song flagged again keeps the issues
 * it already had, the new flag's details win. */
export const addScriptFlags = async (kvNamespace: KVNamespace, songs: SongQualityFlag[]) => {
  const merged = new Map((await getScriptFlags(kvNamespace)).map((flag) => [getFlagKey(flag), flag]));

  for (const flag of songs) {
    const issues = flag.issues.filter(isScriptIssue);
    if (!issues.length) continue;

    const existing = merged.get(getFlagKey(flag));
    const durationShift = issues.includes('duration-shift') ? flag.durationShift : existing?.durationShift;
    merged.set(getFlagKey(flag), {
      ...flag,
      issues: [...new Set([...(existing?.issues ?? []), ...issues])],
      reportCounts: {},
      players: 0,
      durationShift,
    });
  }

  await kvNamespace.put(SCRIPT_FLAGS_KEY, JSON.stringify([...merged.values()]));
};

export const getSongQualityDismissals = async (kvNamespace: KVNamespace): Promise<SongQualityDismissals> => {
  const stored = await kvNamespace.get<SongQualityDismissals>(SONG_QUALITY_DISMISSALS_KEY, 'json');

  return Object.fromEntries(Object.entries(stored ?? {}).filter(([, dismissedAt]) => typeof dismissedAt === 'number'));
};

const recordSongQualityDismissal = async (kvNamespace: KVNamespace, flagKey: string, dismissedAt: number) => {
  const current = await getSongQualityDismissals(kvNamespace);
  const dismissals = Object.fromEntries(
    Object.entries({ ...current, [flagKey]: dismissedAt }).filter(
      ([, time]) => time > dismissedAt - DISMISSAL_RETENTION_MS,
    ),
  );

  await kvNamespace.put(SONG_QUALITY_DISMISSALS_KEY, JSON.stringify(dismissals));
};

export const removeSongQualityFlag = async (
  kvNamespace: KVNamespace,
  songId: string,
  version: SongVersion = 'original',
) => {
  const flagKey = getSongVersionKey(songId, version);
  const [reports, scriptFlags] = await Promise.all([getReportFlags(kvNamespace), getScriptFlags(kvNamespace)]);
  const reportSongs = reports.songs.filter((flag) => getFlagKey(flag) !== flagKey);
  const scriptSongs = scriptFlags.filter((flag) => getFlagKey(flag) !== flagKey);
  const removedReport = reportSongs.length !== reports.songs.length;
  const removedScriptFlag = scriptSongs.length !== scriptFlags.length;

  if (!removedReport && !removedScriptFlag) return false;

  await recordSongQualityDismissal(kvNamespace, flagKey, Date.now());
  if (removedReport) {
    await kvNamespace.put(SONG_QUALITY_FLAGS_KEY, JSON.stringify({ ...reports, songs: reportSongs }));
  }
  if (removedScriptFlag) {
    await kvNamespace.put(SCRIPT_FLAGS_KEY, JSON.stringify(scriptSongs));
  }
  return true;
};
