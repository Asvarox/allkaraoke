import { readFileSync } from 'node:fs';

import type { Plugin } from 'vite';

const VIRTUAL_ID = 'virtual:christmas-song-ids';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

// Same rule as `isChristmasSong`, without its transliteration - editions are plain ASCII
const isChristmasEdition = (edition: unknown) =>
  typeof edition === 'string' && edition.toLowerCase().replace(/[^a-z0-9]/g, '') === 'christmas';

/**
 * Serves `virtual:christmas-song-ids`: the ids of every `#EDITION:Christmas` song in the song index,
 * read at build time so the Worker's Christmas board picks up new songs on the next deploy.
 */
export function christmasSongIds({ indexFile }: { indexFile: string }): Plugin {
  const buildIds = () => {
    const songs = JSON.parse(readFileSync(indexFile, 'utf8')) as Array<{ id: string; edition?: string }>;
    const ids = songs.filter((song) => isChristmasEdition(song.edition)).map((song) => song.id);
    if (ids.length === 0) throw new Error(`${indexFile}: no Christmas songs found`);

    return ids.sort();
  };

  return {
    name: 'christmas-song-ids',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
    load(id) {
      if (id !== RESOLVED_ID) return;
      this.addWatchFile(indexFile);
      return `export default ${JSON.stringify(buildIds())};`;
    },
  };
}
