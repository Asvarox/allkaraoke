// Empty when no catalog is configured, so songs load from this origin
export const songCatalogUrl: string = import.meta.env.VITE_APP_SONGS_URL ?? '';

const devToken: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_APP_SONGS_TOKEN : undefined;

export const fetchFromSongCatalog = (path: string) => {
  const url = `${songCatalogUrl}${path}`;

  return devToken ? fetch(url, { headers: { Authorization: `Bearer ${devToken}` } }) : fetch(url);
};
