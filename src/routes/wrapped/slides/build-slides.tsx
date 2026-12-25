import { ReactNode } from 'react';

import { CatalogueFacts } from '~/routes/wrapped/game-facts';
import { WrappedStats } from '~/routes/wrapped/stats/compute-wrapped';
import { WRAPPED_YEAR } from '~/routes/wrapped/wrapped-season';

import { NewFeatures, NewSongs } from './game';
import {
  BestScore,
  Decades,
  HeadToHead,
  Hours,
  Improvement,
  Languages,
  LongestSession,
  Months,
  SingingStyle,
  TopArtists,
  TopSong,
  Totals,
  Unfinished,
} from './personal';

export interface Slide {
  id: string;
  title: string;
  /** How long it stays before the next one */
  seconds: number;
  content: ReactNode;
}

/** The slides before the summary. The ones there's nothing to say on are left out */
export function buildSlides(stats: WrappedStats, catalogue: CatalogueFacts): Slide[] {
  const { binge, artists, topSong, best, comeback, rivalry, era, languages, walkouts, archetype } = stats;

  const slides: Array<Slide | false | null> = [
    { id: 'totals', title: `Songs sung in ${WRAPPED_YEAR}`, seconds: 7, content: <Totals stats={stats} /> },
    { id: 'months', title: 'Songs by month', seconds: 7, content: <Months stats={stats} /> },
    { id: 'hours', title: 'Songs by time of day', seconds: 7, content: <Hours stats={stats} /> },
    binge && { id: 'session', title: 'Longest session', seconds: 7, content: <LongestSession binge={binge} /> },
    artists.length > 0 && {
      id: 'artists',
      title: 'Top artists',
      seconds: 8,
      content: <TopArtists artists={artists} />,
    },
    topSong && { id: 'song', title: 'Most sung song', seconds: 6, content: <TopSong topSong={topSong} /> },
    best && { id: 'best', title: 'Best score', seconds: 8, content: <BestScore best={best} /> },
    comeback && {
      id: 'improvement',
      title: 'Biggest improvement',
      seconds: 8,
      content: <Improvement comeback={comeback} />,
    },
    rivalry && { id: 'duel', title: 'Most common duel', seconds: 7, content: <HeadToHead rivalry={rivalry} /> },
    era && { id: 'decades', title: 'Songs by decade', seconds: 8, content: <Decades era={era} /> },
    languages.length > 1 && {
      id: 'languages',
      title: 'Languages',
      seconds: 7,
      content: <Languages languages={languages} />,
    },
    walkouts && {
      id: 'unfinished',
      title: 'Unfinished songs',
      seconds: 6,
      content: <Unfinished walkouts={walkouts} />,
    },
    { id: 'style', title: 'Your singing style', seconds: 6, content: <SingingStyle archetype={archetype} /> },
    {
      id: 'new-songs',
      title: `Songs added in ${WRAPPED_YEAR}`,
      seconds: 6,
      content: <NewSongs stats={stats} catalogue={catalogue} />,
    },
    { id: 'features', title: `New in the game in ${WRAPPED_YEAR}`, seconds: 12, content: <NewFeatures /> },
  ];

  return slides.filter((slide) => !!slide);
}
