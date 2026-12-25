import { MAX_POINTS } from '~/consts';
import Typography from '~/modules/elements/akui/primitives/typography';
import { Flag } from '~/modules/elements/flag';
import styles from '~/modules/game-engine/drawing/styles';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { EARLIEST_DECADE, NIGHT_ENDS_AT_HOUR, WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';
import { cn } from '~/utils/cn';

import { Card, Halves, Hero, HeroCard, StatTiles } from '../elements/cards';
import { Columns } from '../elements/columns';
import fitFontSize from '../elements/fit-font-size';
import { fluidText } from '../elements/fluid-text';
import { NoteMeter } from '../elements/note-bar';
import { RankList } from '../elements/rank-list';
import { Caption, Count, Reveal } from '../elements/reveal';
import { SongPanel } from '../elements/song-panel';
import useGrowth from '../elements/use-growth';
import { formatDuration, formatHour, indexOfMax, monthName, plural } from './wording';

/** As many rows as fit a slide */
const LIST_LENGTH = 5;

/** The tiles under a song */
const DETAILS_ROW = 'portrait:flex-1 portrait:grid-cols-2 landscape:h-[28%] landscape:shrink-0 landscape:grid-cols-4';

const songs = (count: number) => (count === 1 ? 'song' : 'songs');

const difficulties: Record<number, string> = { 1: 'Hard', 2: 'Medium', 3: 'Easy' };

export function Totals({ stats }: { stats: WrappedStats }) {
  return (
    <Halves>
      <HeroCard text={formatter.format(stats.runs)} unit="songs">
        <Count to={stats.runs} />
      </HeroCard>
      <StatTiles
        className="grid-cols-2"
        stats={[
          ['Different songs', formatter.format(stats.uniqueSongs)],
          ['Time singing', formatDuration(stats.minutes)],
          ['Days with singing', formatter.format(stats.nights)],
          ['Most days in a row', formatter.format(stats.streak)],
        ]}
      />
    </Halves>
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
      <Halves>
        <HeroCard text={formatter.format(binge.runs)} unit="songs">
          <Count to={binge.runs} />
        </HeroCard>
        <StatTiles
          className="grid-cols-2 [&>:first-child]:col-span-2"
          stats={[
            ['Date', binge.startedAt.format('D MMMM')],
            ['Started at', binge.startedAt.format('HH:mm')],
            ['Ended at', binge.endedAt.format('HH:mm')],
          ]}
        />
      </Halves>
      <Caption after={1}>Songs sung with breaks of up to 30 minutes.</Caption>
    </>
  );
}

export function TopArtists({ artists }: { artists: WrappedStats['artists'] }) {
  return (
    <RankList
      unit={songs}
      items={artists.slice(0, LIST_LENGTH).map(({ name, runs, songs: different }) => ({
        name,
        subtitle: plural(different, 'different song'),
        value: runs,
      }))}
    />
  );
}

export function TopSong({ topSong: { song, runs } }: { topSong: NonNullable<WrappedStats['topSong']> }) {
  return (
    <SongPanel song={song}>
      <Hero text={`${formatter.format(runs)} times`} height="30cqh">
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
        <Hero text={formatter.format(score)} height="36cqh">
          <Count to={score} />
        </Hero>
      </SongPanel>
      <StatTiles
        className={DETAILS_ROW}
        after={0.8}
        stats={[
          ['Singer', name],
          ['Difficulty', difficulties[tolerance] ?? 'Other'],
          ['Of maximum score', `${Math.min(100, Math.floor((score / MAX_POINTS) * 100))}%`],
          ['Date', date.format('D MMM')],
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
        <Hero text={`+${formatter.format(to - from)}`} height="36cqh">
          +<Count to={to - from} />
        </Hero>
      </SongPanel>
      <StatTiles
        className={DETAILS_ROW}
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
      <div className="ph-no-capture grid min-h-0 w-full flex-1 auto-rows-fr gap-3 lg:gap-4 landscape:grid-cols-2">
        {names.map((name, index) => {
          const player = index as 0 | 1;
          return (
            <Reveal key={name} after={index * 0.15} className="min-h-28 min-w-0">
              <Card className="gap-[4cqh]">
                <Typography
                  title={name}
                  className="text-shadow-legible line-clamp-2 leading-[1.1] font-bold text-balance"
                  style={{
                    color: styles.colors.players[player].text,
                    fontSize: fitFontSize(name, { height: '34cqh', minLength: 8 }),
                  }}>
                  {name}
                </Typography>
                <Typography className="text-[length:clamp(1.5rem,20cqh,6rem)] leading-none font-bold">
                  {plural(wins[index], 'win')}
                </Typography>
                <NoteMeter
                  kind="sung"
                  player={player}
                  share={(wins[index] / meetings) * growth}
                  height="clamp(1rem, 11cqh, 3rem)"
                  className="mt-[2cqh] w-full"
                />
              </Card>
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
    <RankList
      unit={songs}
      items={languages.slice(0, LIST_LENGTH).map(({ name, runs }) => ({
        name,
        icon: <Flag language={[name]} className="h-[0.8em] w-[1.2em] shrink-0 rounded-sm object-cover" />,
        value: runs,
      }))}
    />
  );
}

export function Unfinished({ walkouts: { runs, song } }: { walkouts: NonNullable<WrappedStats['walkouts']> }) {
  return (
    <>
      <SongPanel song={song}>
        <Hero text={plural(runs, 'song')} height="30cqh">
          <Count to={runs} /> {runs === 1 ? 'song' : 'songs'}
        </Hero>
      </SongPanel>
      <Caption>
        Ended before the halfway point. {runs === 1 ? 'It was' : 'Most often it was'} <strong>{song.title}</strong> by{' '}
        {song.artist}.
      </Caption>
    </>
  );
}

export function SingingStyle({ archetype }: { archetype: WrappedStats['archetype'] }) {
  return (
    <Card className="min-h-40 flex-1 gap-[5cqh]">
      <Hero text={archetype.name} height="62cqh" />
      <Typography as="p" className={cn('text-center leading-snug text-balance', fluidText.subtitle)}>
        {archetype.description}
      </Typography>
    </Card>
  );
}
