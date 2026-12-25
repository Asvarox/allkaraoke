import { formatter } from '~/routes/game/singing/game-overlay/components/score-text';
import { Halves, HeroCard, StatTiles } from '~/routes/wrapped/elements/cards';
import { Count } from '~/routes/wrapped/elements/reveal';
import { CatalogueFacts, getFinishYear } from '~/routes/wrapped/game-facts';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';

export function NewSongs({ stats, catalogue }: { stats: WrappedStats; catalogue: CatalogueFacts }) {
  return (
    <Halves>
      <HeroCard text={formatter.format(catalogue.added)} unit="songs">
        <Count to={catalogue.added} />
      </HeroCard>
      <StatTiles
        className="grid-cols-2 [&>*:last-child]:col-span-2"
        stats={[
          ['In the game', formatter.format(catalogue.after)],
          ['Sung by you', formatter.format(stats.uniqueSongs)],
          ['At your pace, you sing them all by', String(getFinishYear(catalogue.after, stats.uniqueSongs))],
        ]}
      />
    </Halves>
  );
}
