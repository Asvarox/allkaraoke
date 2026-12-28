import { Dayjs } from 'dayjs';
import { countBy, groupBy, maxBy, sumBy, uniq } from 'es-toolkit';

import { GAME_MODE, SongPreview } from '~/interfaces';
import { SongStats } from '~/modules/songs/stats/common';
import { MIN_RUNS, WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

import { Archetype, pickArchetype } from './archetype';
import { collectRuns, Run } from './runs';

export type WrappedSong = Pick<SongPreview, 'id' | 'artist' | 'title' | 'video'>;

export interface Performance {
  song: WrappedSong;
  name: string;
  score: number;
  date: Dayjs;
  tolerance: number;
}

export interface WrappedStats {
  runs: number;
  uniqueSongs: number;
  /** The ones of them that haven't been removed from the game */
  uniqueSongsInGame: number;
  minutes: number;
  /** Everybody's scores put together */
  points: number;
  /** Days with any singing. A party past midnight still belongs to the day it started on */
  nights: number;
  /** Most of those days in a row */
  streak: number;
  /** Runs per month, January first */
  months: number[];
  /** Runs per hour of the day, midnight first */
  hours: number[];
  /** The run that ended the latest into a night */
  latest: { endedAt: Dayjs; song: WrappedSong | undefined };
  binge: { runs: number; startedAt: Dayjs; endedAt: Dayjs } | null;
  /** Most sung first */
  artists: Array<{ name: string; runs: number; songs: number }>;
  topSong: { song: WrappedSong; runs: number } | null;
  best: Performance | null;
  comeback: { song: WrappedSong; name: string; from: number; to: number; attempts: number } | null;
  rivalry: { names: [string, string]; wins: [number, number]; meetings: number } | null;
  era: { medianYear: number; oldest: { song: WrappedSong; year: number }; decades: Decade[] } | null;
  /** Most sung first */
  languages: Array<{ name: string; runs: number }>;
  walkouts: { runs: number; song: WrappedSong } | null;
  archetype: Archetype;
}

export interface Decade {
  /** {@link EARLIEST_DECADE} stands for everything before it too */
  decade: number;
  runs: number;
}

/** Keeps a carol from the 1800s from stretching the timeline */
export const EARLIEST_DECADE = 1940;

/** Before this hour it's still last night */
export const NIGHT_ENDS_AT_HOUR = 5;
/** A longer break than this between two songs, and it's another sitting */
const BINGE_BREAK_MINUTES = 30;
const MIN_BINGE_RUNS = 3;
const MIN_RIVAL_MEETINGS = 3;
const MIN_RUNS_FOR_ERA = 5;
const WALKOUT_BELOW_PROGRESS = 0.5;
const COMPLETED_FROM_PROGRESS = 0.9;
const MIN_COMEBACK_POINTS = 50_000;

const nightOf = (date: Dayjs) => date.subtract(NIGHT_ENDS_AT_HOUR, 'hours').startOf('day');

const toWrappedSong = ({ id, artist, title, video }: SongPreview): WrappedSong => ({ id, artist, title, video });

const hasSong = (run: Run): run is Run & { song: SongPreview } => !!run.song;

/** `null` when too little was sung in the year */
export function computeWrapped(
  allStats: Record<string, SongStats>,
  songsByKey: Map<string, SongPreview>,
): WrappedStats | null {
  const runs = collectRuns(allStats, songsByKey);
  if (runs.length < MIN_RUNS) return null;

  const uniqueSongs = uniq(runs.map((run) => run.songKey)).length;
  const binge = findBinge(runs);
  const artists = rankArtists(runs);
  const topSong = findTopSong(runs);
  const languages = rankLanguages(runs);
  const shareOf = (predicate: (run: Run) => boolean) => runs.filter(predicate).length / runs.length;

  return {
    runs: runs.length,
    uniqueSongs,
    uniqueSongsInGame: uniq(runs.filter(hasSong).map((run) => run.songKey)).length,
    minutes: Math.round(sumBy(runs, (run) => run.sungSeconds) / 60),
    points: Math.round(sumBy(runs, (run) => sumBy(run.scores, ({ score }) => score))),
    ...countNights(runs),
    months: tally(runs, 12, (run) => run.endedAt.month()),
    hours: tally(runs, 24, (run) => run.endedAt.hour()),
    latest: findLatest(runs),
    binge,
    artists,
    topSong,
    best: findBest(runs),
    comeback: findComeback(runs),
    rivalry: findRivalry(runs),
    era: findEra(runs),
    languages,
    walkouts: findWalkouts(runs),
    archetype: pickArchetype({
      runs: runs.length,
      bingeRuns: binge?.runs ?? 0,
      languages: languages.length,
      topArtistShare: (artists[0]?.runs ?? 0) / runs.length,
      topSongShare: (topSong?.runs ?? 0) / runs.length,
      uniqueShare: uniqueSongs / runs.length,
      lateNightShare: shareOf((run) => run.endedAt.hour() < NIGHT_ENDS_AT_HOUR),
      before1990Share: shareOf((run) => (releaseYear(run) ?? Infinity) < 1990),
      hardShare: shareOf((run) => run.tolerance === 1),
      battleShare: shareOf((run) => run.mode !== GAME_MODE.CO_OP && run.scores.length > 1),
      walkoutShare: shareOf((run) => run.progress < WALKOUT_BELOW_PROGRESS),
    }),
  };
}

function tally(runs: Run[], size: number, slotOf: (run: Run) => number) {
  const counts = new Array<number>(size).fill(0);
  runs.forEach((run) => counts[slotOf(run)]++);
  return counts;
}

function countNights(runs: Run[]) {
  const nights = uniq(runs.map((run) => nightOf(run.endedAt).valueOf()));
  let streak = 1;
  let current = 1;
  for (let i = 1; i < runs.length; i++) {
    const daysApart = nightOf(runs[i].endedAt).diff(nightOf(runs[i - 1].endedAt), 'days', true);
    if (daysApart === 0) continue;
    // Rounded, as a day is an hour off when the clocks change
    current = Math.round(daysApart) === 1 ? current + 1 : 1;
    streak = Math.max(streak, current);
  }
  return { nights: nights.length, streak };
}

function findLatest(runs: Run[]): WrappedStats['latest'] {
  const latest = maxBy(runs, (run) => run.endedAt.diff(nightOf(run.endedAt)))!;
  return { endedAt: latest.endedAt, song: latest.song && toWrappedSong(latest.song) };
}

function findBinge(runs: Run[]): WrappedStats['binge'] {
  const sittings: Run[][] = [];
  for (const run of runs) {
    const sitting = sittings.at(-1);
    const previous = sitting?.at(-1);
    if (sitting && previous && run.startedAt.diff(previous.endedAt, 'minutes', true) <= BINGE_BREAK_MINUTES) {
      sitting.push(run);
    } else {
      sittings.push([run]);
    }
  }

  const longest = maxBy(sittings, (sitting) => sitting.length)!;
  if (longest.length < MIN_BINGE_RUNS) return null;
  return { runs: longest.length, startedAt: longest[0].startedAt, endedAt: longest.at(-1)!.endedAt };
}

function rankArtists(runs: Run[]): WrappedStats['artists'] {
  return Object.entries(groupBy(runs.filter(hasSong), (run) => run.song.artist))
    .map(([name, artistRuns]) => ({
      name,
      runs: artistRuns.length,
      songs: uniq(artistRuns.map((run) => run.songKey)).length,
    }))
    .sort((a, b) => b.runs - a.runs || b.songs - a.songs || a.name.localeCompare(b.name));
}

function mostSung(runs: Run[]) {
  const top = maxBy(Object.values(groupBy(runs.filter(hasSong), (run) => run.songKey)), (songRuns) => songRuns.length);
  return top ? { song: toWrappedSong(top[0].song), runs: top.length } : null;
}

function findTopSong(runs: Run[]): WrappedStats['topSong'] {
  const top = mostSung(runs);
  return top && top.runs > 1 ? top : null;
}

function findBest(runs: Run[]): WrappedStats['best'] {
  const performances = runs.filter(hasSong).flatMap((run) =>
    run.scores.map(({ name, score }): Performance => ({
      song: toWrappedSong(run.song),
      name,
      score,
      date: run.endedAt,
      tolerance: run.tolerance,
    })),
  );
  return maxBy(performances, ({ score }) => score) ?? null;
}

/** The biggest gain over somebody's first go at a song, on the same difficulty */
function findComeback(runs: Run[]): WrappedStats['comeback'] {
  const attempts = runs
    .filter(hasSong)
    .filter((run) => run.progress >= COMPLETED_FROM_PROGRESS)
    .flatMap((run) => run.scores.map(({ name, score }) => ({ run, name, score })));

  const comebacks = Object.values(
    groupBy(attempts, ({ run, name }) => JSON.stringify([run.songKey, name, run.tolerance])),
  ).map((tries) => {
    const [first] = tries;
    const top = maxBy(tries, ({ score }) => score)!;
    return {
      song: toWrappedSong(first.run.song),
      name: first.name,
      from: first.score,
      to: top.score,
      attempts: tries.indexOf(top) + 1,
    };
  });

  const biggest = maxBy(comebacks, ({ from, to }) => to - from);
  return biggest && biggest.to - biggest.from >= MIN_COMEBACK_POINTS ? biggest : null;
}

function findRivalry(runs: Run[]): WrappedStats['rivalry'] {
  const rivalries = new Map<string, NonNullable<WrappedStats['rivalry']>>();

  runs
    // Singers in co-op share one score
    .filter((run) => run.mode !== GAME_MODE.CO_OP)
    .forEach(({ scores }) =>
      scores.forEach((one, index) =>
        scores.slice(index + 1).forEach((other) => {
          if (one.name === other.name) return;
          const [first, second] = [one, other].sort((a, b) => a.name.localeCompare(b.name));
          const key = JSON.stringify([first.name, second.name]);
          const rivalry = rivalries.get(key) ?? { names: [first.name, second.name], wins: [0, 0], meetings: 0 };
          rivalry.meetings++;
          if (first.score > second.score) rivalry.wins[0]++;
          if (second.score > first.score) rivalry.wins[1]++;
          rivalries.set(key, rivalry);
        }),
      ),
    );

  const fiercest = maxBy([...rivalries.values()], ({ meetings }) => meetings);
  if (!fiercest || fiercest.meetings < MIN_RIVAL_MEETINGS) return null;
  if (fiercest.wins[0] >= fiercest.wins[1]) return fiercest;
  return {
    names: [fiercest.names[1], fiercest.names[0]],
    wins: [fiercest.wins[1], fiercest.wins[0]],
    meetings: fiercest.meetings,
  };
}

function releaseYear({ song }: Run) {
  const year = Number(song?.year);
  return Number.isInteger(year) && year > 1000 && year <= WRAPPED_YEAR ? year : undefined;
}

function findEra(runs: Run[]): WrappedStats['era'] {
  const dated = runs
    .filter(hasSong)
    .flatMap((run) => {
      const year = releaseYear(run);
      return year ? [{ song: run.song, year }] : [];
    })
    .sort((a, b) => a.year - b.year);
  if (dated.length < MIN_RUNS_FOR_ERA) return null;

  const medianYear = dated[Math.floor(dated.length / 2)].year;
  const decadeOf = (year: number) => Math.max(EARLIEST_DECADE, Math.floor(year / 10) * 10);
  const perDecade = countBy(dated, ({ year }) => decadeOf(year));
  const first = decadeOf(dated[0].year);
  const last = decadeOf(dated.at(-1)!.year);

  return {
    medianYear,
    oldest: { song: toWrappedSong(dated[0].song), year: dated[0].year },
    // The empty ones in between too, so the timeline has no jumps
    decades: Array.from({ length: (last - first) / 10 + 1 }, (_, index) => {
      const decade = first + index * 10;
      return { decade, runs: perDecade[decade] ?? 0 };
    }),
  };
}

function rankLanguages(runs: Run[]): WrappedStats['languages'] {
  const languages = runs.flatMap((run) => run.song?.language ?? []).filter((language) => language !== 'Other');
  return Object.entries(countBy(languages, (language) => language))
    .map(([name, count]) => ({ name, runs: count }))
    .sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name));
}

function findWalkouts(runs: Run[]): WrappedStats['walkouts'] {
  const abandoned = runs.filter((run) => run.progress < WALKOUT_BELOW_PROGRESS);
  const worst = mostSung(abandoned);
  return worst && { runs: abandoned.length, song: worst.song };
}
