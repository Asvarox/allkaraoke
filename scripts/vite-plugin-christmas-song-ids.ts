import { readFileSync } from 'node:fs';

import type { Plugin } from 'vite';

const VIRTUAL_ID = 'virtual:christmas-song-ids';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

type IndexEntry = { id: string; edition?: string };

// Same rule as `isChristmasSong`, without its transliteration - editions are plain ASCII
const isChristmasEdition = (edition: unknown) =>
  typeof edition === 'string' && edition.toLowerCase().replace(/[^a-z0-9]/g, '') === 'christmas';

const fetchCatalogIndex = async (catalogUrl: string): Promise<IndexEntry[]> => {
  const url = `${catalogUrl}/songs/index.json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: failed to fetch the song index (${response.status})`);
  return response.json();
};

/**
 * Serves `virtual:christmas-song-ids`: the ids of every `#EDITION:Christmas` song in the song index,
 * read at build time so the Worker's Christmas board picks up new songs on the next deploy.
 * The index comes from the song catalog when `catalogUrl` is set, otherwise from the local `indexFile`.
 */
export function christmasSongIds({ indexFile, catalogUrl }: { indexFile: string; catalogUrl?: string }): Plugin {
  const source = catalogUrl ? `${catalogUrl}/songs/index.json` : indexFile;
  const buildIds = async () => {
    const songs: IndexEntry[] = catalogUrl
      ? await fetchCatalogIndex(catalogUrl)
      : JSON.parse(readFileSync(indexFile, 'utf8'));
    const ids = songs.filter((song) => isChristmasEdition(song.edition)).map((song) => song.id);
    if (ids.length === 0) throw new Error(`${source}: no Christmas songs found`);

    return ids.sort();
  };

  return {
    name: 'christmas-song-ids',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
    async load(id) {
      if (id !== RESOLVED_ID) return;
      if (!catalogUrl) this.addWatchFile(indexFile);
      return `export default ${JSON.stringify(await buildIds())};`;
    },
  };
}
