import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { Count, Hero, Reveal } from '~/routes/wrapped/elements/reveal';
import { StatTiles } from '~/routes/wrapped/elements/stat-tiles';
import { CatalogueFacts, newFeatures } from '~/routes/wrapped/game-facts';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';

export function NewSongs({ stats, catalogue }: { stats: WrappedStats; catalogue: CatalogueFacts }) {
  return (
    <>
      <Hero>
        <Count to={catalogue.added} /> songs
      </Hero>
      <StatTiles
        stats={[
          ['Songs in the game', formatter.format(catalogue.after)],
          ['Different songs you sang', formatter.format(stats.uniqueSongs)],
        ]}
      />
    </>
  );
}

export function NewFeatures() {
  return (
    <ul className="grid w-full gap-2 lg:grid-cols-2">
      {newFeatures.map(({ month, name, description }, index) => (
        <li key={name}>
          <Reveal after={index * 0.12}>
            <Box className="w-full flex-row justify-start gap-3 px-3 py-2 text-left">
              <span className="flex min-w-0 flex-1 flex-col">
                <Typography className="text-md leading-snug font-bold">{name}</Typography>
                <Typography className="text-sm opacity-80">{description}</Typography>
              </span>
              <Typography className="shrink-0 text-sm opacity-70">{month}</Typography>
            </Box>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
