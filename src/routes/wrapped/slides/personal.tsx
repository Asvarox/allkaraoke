import { MAX_POINTS } from '~/consts';
import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { ProgressBar } from '~/modules/elements/akui/progress-bar';
import { Flag } from '~/modules/elements/flag';
import styles from '~/modules/game-engine/drawing/styles';
import ScoreboardRow from '~/modules/scoreboard/scoreboard-row';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { EARLIEST_DECADE, NIGHT_ENDS_AT_HOUR, WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';

import { Columns } from '../elements/columns';
import { Caption, Count, Hero, Reveal } from '../elements/reveal';
import { SongPanel } from '../elements/song-panel';
import { StatTiles } from '../elements/stat-tiles';
import useGrowth from '../elements/use-growth';
import { formatDuration, formatHour, indexOfMax, monthName, plural } from './wording';

/** As many rows as fit a slide */
const LIST_LENGTH = 5;

const difficulties: Record<number, string> = { 1: 'Hard', 2: 'Medium', 3: 'Easy' };

export function Totals({ stats }: { stats: WrappedStats }) {
  return (
    <>
      <Hero>
        <Count to={stats.runs} /> songs
      </Hero>
      <StatTiles
        stats={[
          ['Different songs', formatter.format(stats.uniqueSongs)],
          ['Time singing', formatDuration(stats.minutes)],
          ['Days with singing', formatter.format(stats.nights)],
          ['Most days in a row', formatter.format(stats.streak)],
        ]}
      />
    </>
  );
}

export function Months({ stats: { months } }: { stats: WrappedStats }) {
  const busiest = indexOfMax(months);

  return (
    <>
      <Columns
        label="Songs sung per month"
        items={months.map((value, month) => ({
          label: monthName(month),
          tick: monthName(month).slice(0, 3),
          value,
        }))}
      />
      <Caption>
        You sang the most in <strong>{monthName(busiest)}</strong>: {plural(months[busiest], 'song')}.
      </Caption>
    </>
  );
}

export function Hours({ stats: { hours, latest } }: { stats: WrappedStats }) {
  const busiest = indexOfMax(hours);

  return (
    <>
      <Columns
        label="Songs sung per hour of the day"
        // From early morning, so an evening that ran past midnight stays in one piece
        items={hours
          .map((_, index) => (index + NIGHT_ENDS_AT_HOUR) % 24)
          .map((hour) => ({
            label: formatHour(hour),
            tick: hour % 6 === 0 ? formatHour(hour) : undefined,
            value: hours[hour],
          }))}
      />
      <Caption>
        You sang the most between{' '}
        <strong>
          {formatHour(busiest)} and {formatHour(busiest + 1)}
        </strong>
        . Your latest song ended at <strong>{latest.endedAt.format('HH:mm')}</strong>.
      </Caption>
    </>
  );
}

export function LongestSession({ binge }: { binge: NonNullable<WrappedStats['binge']> }) {
  return (
    <>
      <Hero>
        <Count to={binge.runs} /> songs
      </Hero>
      <StatTiles
        stats={[
          ['Date', binge.startedAt.format('D MMMM')],
          ['Started at', binge.startedAt.format('HH:mm')],
          ['Ended at', binge.endedAt.format('HH:mm')],
        ]}
      />
      <Caption after={1}>Songs sung with breaks of up to 30 minutes.</Caption>
    </>
  );
}

export function TopArtists({ artists }: { artists: WrappedStats['artists'] }) {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-1">
      {artists.slice(0, LIST_LENGTH).map(({ name, runs, songs }, index) => (
        <Reveal key={name} after={index * 0.15}>
          <ScoreboardRow
            position={index + 1}
            name={name}
            subtitle={plural(songs, 'different song')}
            score={runs}
            meta={runs === 1 ? 'song sung' : 'songs sung'}
            highlighted={index === 0}
          />
        </Reveal>
      ))}
    </div>
  );
}

export function TopSong({ topSong: { song, runs } }: { topSong: NonNullable<WrappedStats['topSong']> }) {
  return (
    <SongPanel song={song}>
      <Hero className="mt-2 md:text-left">
        <Count to={runs} /> times
      </Hero>
    </SongPanel>
  );
}

export function BestScore({ best }: { best: NonNullable<WrappedStats['best']> }) {
  const { song, name, score, date, tolerance } = best;

  return (
    <>
      <SongPanel song={song}>
        <Hero className="mt-2 md:text-left">
          <Count to={score} />
        </Hero>
      </SongPanel>
      <StatTiles
        after={0.8}
        stats={[
          ['Singer', name],
          ['Difficulty', difficulties[tolerance] ?? 'Other'],
          ['Of maximum score', `${Math.min(100, Math.floor((score / MAX_POINTS) * 100))}%`],
          ['Date', date.format('D MMMM')],
        ]}
      />
    </>
  );
}

export function Improvement({ comeback }: { comeback: NonNullable<WrappedStats['comeback']> }) {
  const { song, name, from, to, attempts } = comeback;

  return (
    <>
      <SongPanel song={song}>
        <Hero className="mt-2 md:text-left">
          +<Count to={to - from} />
        </Hero>
      </SongPanel>
      <StatTiles
        after={0.8}
        stats={[
          ['Singer', name],
          ['First score', formatter.format(from)],
          ['Best score', formatter.format(to)],
          ['Attempts', formatter.format(attempts)],
        ]}
      />
    </>
  );
}

export function HeadToHead({ rivalry: { names, wins, meetings } }: { rivalry: NonNullable<WrappedStats['rivalry']> }) {
  const growth = useGrowth(0.3);

  return (
    <>
      <div className="ph-no-capture flex w-full max-w-3xl flex-col gap-2">
        {names.map((name, index) => {
          const { text } = styles.colors.players[index as 0 | 1];
          return (
            <Reveal key={name} after={index * 0.15}>
              <Box className="w-full items-stretch gap-2 px-3 py-3">
                <div className="flex items-baseline justify-between gap-4 text-2xl font-bold">
                  <Typography className="truncate text-2xl" style={{ color: text }}>
                    {name}
                  </Typography>
                  <Typography className="shrink-0 text-2xl">{plural(wins[index], 'win')}</Typography>
                </div>
                <ProgressBar progress={(wins[index] / meetings) * growth} color={text} />
              </Box>
            </Reveal>
          );
        })}
      </div>
      <Caption>
        They sang against each other <strong>{plural(meetings, 'time')}</strong>.
      </Caption>
    </>
  );
}

export function Decades({ era }: { era: NonNullable<WrappedStats['era']> }) {
  return (
    <>
      <Columns
        label="Songs sung per decade they came out in"
        items={era.decades.map(({ decade, runs }) => ({
          label: decade === EARLIEST_DECADE ? `${decade}s and before` : `${decade}s`,
          tick: `${decade}s`,
          value: runs,
        }))}
      />
      <Caption>
        Half of the songs you sang came out in <strong>{era.medianYear}</strong> or later. The oldest was{' '}
        <strong>{era.oldest.song.title}</strong> from {era.oldest.year}.
      </Caption>
    </>
  );
}

export function Languages({ languages }: { languages: WrappedStats['languages'] }) {
  return (
    <div className="flex w-full max-w-3xl flex-col gap-1">
      {languages.slice(0, LIST_LENGTH).map(({ name, runs }, index) => (
        <Reveal key={name} after={index * 0.15}>
          <ScoreboardRow
            position={index + 1}
            name={
              <>
                <Flag language={[name]} className="h-4 w-6 rounded-sm object-cover" />
                {name}
              </>
            }
            score={runs}
            meta={runs === 1 ? 'song sung' : 'songs sung'}
          />
        </Reveal>
      ))}
    </div>
  );
}

export function Unfinished({ walkouts: { runs, song } }: { walkouts: NonNullable<WrappedStats['walkouts']> }) {
  return (
    <>
      <Hero>
        <Count to={runs} /> {runs === 1 ? 'song' : 'songs'}
      </Hero>
      <Caption>
        Ended before the halfway point. {runs === 1 ? 'It was' : 'Most often it was'} <strong>{song.title}</strong> by{' '}
        {song.artist}.
      </Caption>
    </>
  );
}

export function SingingStyle({ archetype }: { archetype: WrappedStats['archetype'] }) {
  return (
    <>
      <Hero>{archetype.name}</Hero>
      <Caption>{archetype.description}</Caption>
    </>
  );
}
