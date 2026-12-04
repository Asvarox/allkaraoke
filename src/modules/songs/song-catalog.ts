const catalogUrl = import.meta.env.VITE_APP_SONGS_URL ?? '';

const devToken: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_APP_SONGS_TOKEN : undefined;

export const songCatalogUrl = (path: string) => `${catalogUrl}${path}`;

export const fetchFromSongCatalog = (path: string) =>
  devToken
    ? fetch(songCatalogUrl(path), { headers: { Authorization: `Bearer ${devToken}` } })
    : fetch(songCatalogUrl(path));
