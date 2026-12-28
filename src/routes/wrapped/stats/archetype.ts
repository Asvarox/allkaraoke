export interface ArchetypeTraits {
  runs: number;
  /** Runs in the longest sitting */
  bingeRuns: number;
  languages: number;
  /** Shares of all the runs, 0-1 */
  topArtistShare: number;
  topSongShare: number;
  uniqueShare: number;
  lateNightShare: number;
  before1990Share: number;
  hardShare: number;
  battleShare: number;
  walkoutShare: number;
}

export interface Archetype {
  id: string;
  name: string;
  description: string;
}

interface Candidate extends Archetype {
  /** How strongly the traits show, where 1 is an unmistakable case */
  strength: (traits: ArchetypeTraits) => number;
}

const candidates: Candidate[] = [
  {
    id: 'marathoner',
    name: 'Marathon singer',
    description: 'You like long sessions, with many songs in a row.',
    strength: ({ bingeRuns }) => bingeRuns / 20,
  },
  {
    id: 'superfan',
    name: 'Loyal fan',
    description: 'You often sing songs by the same artist.',
    strength: ({ topArtistShare }) => topArtistShare / 0.35,
  },
  {
    id: 'on-repeat',
    name: 'Repeat singer',
    description: 'You often go back to the same song.',
    strength: ({ topSongShare }) => topSongShare / 0.25,
  },
  {
    id: 'night-owl',
    name: 'Night owl',
    description: 'You often sing after midnight.',
    strength: ({ lateNightShare }) => lateNightShare / 0.35,
  },
  {
    id: 'time-traveller',
    name: 'Oldies fan',
    description: 'You mostly sing songs from before 1990.',
    strength: ({ before1990Share }) => before1990Share / 0.5,
  },
  {
    id: 'polyglot',
    name: 'Polyglot',
    description: 'You sing in many languages.',
    strength: ({ languages }) => languages / 6,
  },
  {
    id: 'daredevil',
    name: 'Hard mode singer',
    description: 'You mostly sing on Hard difficulty.',
    strength: ({ hardShare }) => hardShare / 0.7,
  },
  {
    id: 'gladiator',
    name: 'Competitor',
    description: 'You mostly sing against others.',
    strength: ({ battleShare }) => battleShare / 0.9,
  },
  {
    id: 'skipper',
    name: 'Song skipper',
    description: 'You often end songs before the halfway point.',
    strength: ({ walkoutShare }) => walkoutShare / 0.4,
  },
  {
    id: 'explorer',
    name: 'Explorer',
    description: 'You rarely sing the same song twice.',
    // Nearly everyone sings mostly different songs, so only counts once there are plenty of them
    strength: ({ uniqueShare, runs }) => uniqueShare * Math.min(1, runs / 60),
  },
];

const allRounder: Archetype = {
  id: 'all-rounder',
  name: 'All-rounder',
  description: 'You sing a bit of everything.',
};

/** Weaker than this and no trait really stands out */
const MIN_STRENGTH = 0.6;

export function pickArchetype(traits: ArchetypeTraits): Archetype {
  const ranked = candidates
    .map((candidate) => ({ candidate, strength: candidate.strength(traits) }))
    .sort((a, b) => b.strength - a.strength);
  const [{ candidate, strength }] = ranked;
  if (strength < MIN_STRENGTH) return allRounder;

  const { id, name, description } = candidate;
  return { id, name, description };
}
