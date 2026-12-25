import Box from '~/modules/elements/akui/primitives/box';
import Typography from '~/modules/elements/akui/primitives/typography';
import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { Halves, HeroCard, StatTiles } from '~/routes/wrapped/elements/cards';
import { fluidText } from '~/routes/wrapped/elements/fluid-text';
import { Count, Reveal } from '~/routes/wrapped/elements/reveal';
import { CatalogueFacts, newFeatures } from '~/routes/wrapped/game-facts';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';
import { cn } from '~/utils/cn';

export function NewSongs({ stats, catalogue }: { stats: WrappedStats; catalogue: CatalogueFacts }) {
  return (
    <Halves>
      <HeroCard text={formatter.format(catalogue.added)} unit="songs">
        <Count to={catalogue.added} />
      </HeroCard>
      <StatTiles
        stats={[
          ['Songs in the game', formatter.format(catalogue.after)],
          ['Different songs you sang', formatter.format(stats.uniqueSongs)],
        ]}
      />
    </Halves>
  );
}

export function NewFeatures() {
  return (
    <ul className="grid min-h-0 w-full flex-1 auto-rows-fr gap-2 lg:gap-3 landscape:grid-cols-2">
      {newFeatures.map(({ month, name, description }, index) => (
        // An odd one out takes the whole last row
        <li key={name} className="landscape:last:odd:col-span-2">
          <Reveal after={index * 0.12} className="h-full">
            <Box className="h-full w-full flex-row justify-start gap-3 border border-white/10 px-3 py-1 text-left lg:px-6">
              <span className="flex min-w-0 flex-1 flex-col">
                <Typography active className={cn('leading-tight font-bold', fluidText.subtitle)}>
                  {name}
                </Typography>
                <Typography className="text-[length:clamp(0.875rem,2.7vmin,2rem)] leading-snug">
                  {description}
                </Typography>
              </span>
              <Typography
                className={cn('phone:landscape:hidden shrink-0 self-start pt-[0.6em] opacity-70', fluidText.label)}>
                {month}
              </Typography>
            </Box>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
