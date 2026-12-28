export interface UnverifiedSongsEnv {
  UNVERIFIED_SONGS_KV?: KVNamespace;
  SHARED_SONGS_KV?: KVNamespace;
}

export const getUnverifiedSongsKv = (env: UnverifiedSongsEnv) => env.UNVERIFIED_SONGS_KV ?? env.SHARED_SONGS_KV;
