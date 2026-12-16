import { onRequest as songQualityFlagsBrowserAdminOnRequest } from '../functions/admin/song-quality-flags';
import { onRequest as unverifiedSongBrowserAdminOnRequest } from '../functions/admin/unverified-song';
import { onRequest as unverifiedSongsBrowserAdminOnRequest } from '../functions/admin/unverified-songs';
import { onRequest as proxyOnRequest } from '../functions/proxy';
import { onRequest as songQualityFlagsAdminOnRequest } from '../functions/song-quality-flags-admin';
import { onRequest as unverifiedSongOnRequest } from '../functions/unverified-song';
import { onRequest as unverifiedSongsOnRequest } from '../functions/unverified-songs';
import { onRequest as unverifiedSongsAdminOnRequest } from '../functions/unverified-songs-admin';
import {
  eventFromBoardPath,
  handleEventLeaderboardRead,
  handleLeaderboardRead,
  handleLeaderboardSubmit,
  handleSongLeaderboardRead,
} from './leaderboard';
import { handleLeaderboardAdmin } from './leaderboard-admin';
import { LeaderboardBoard } from './leaderboard-do';
import { OnlineDirectory } from './online-directory-do';
import { handleOnlineSignaling, OnlineSignalingEnv } from './online-signaling';
import { RemoteMicDirectory } from './remote-mic-directory-do';
import { handleRemoteMicSignaling, RemoteMicSignalingEnv } from './remote-mic-signaling';
import {
  ADMIN_CATALOG_CHANGES_PATH,
  handleAdminCatalogChange,
  handleSongSharingAdmin,
  handleSongSharingWrite,
  isSongSharingPath,
  SONG_SHARING_ADMIN_PREFIX,
  SongSharingEnv,
} from './song-sharing';

export { LeaderboardBoard, OnlineDirectory, RemoteMicDirectory };

interface WorkerEnv extends OnlineSignalingEnv, RemoteMicSignalingEnv, SongSharingEnv {
  ADMIN_PANEL_PASSWORD?: string;
  ASSETS?: Fetcher;
  UNVERIFIED_SONGS_ADMIN_TOKEN?: string;
  SHARED_SONGS_ADMIN_TOKEN?: string;
  UNVERIFIED_SONGS_KV?: KVNamespace;
  SHARED_SONGS_KV?: KVNamespace;
  LEADERBOARD_KV?: KVNamespace;
  LEADERBOARD_BOARD?: DurableObjectNamespace<LeaderboardBoard>;
  LEADERBOARD_RATE_LIMITER?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
}

type WorkerRouteParams = Record<string, string | string[]>;

type PagesLikeContext = {
  request: Request;
  env: WorkerEnv;
  params: WorkerRouteParams;
  waitUntil: ExecutionContext['waitUntil'];
  next: () => Promise<Response>;
  data: unknown;
  functionPath: string;
};

type PagesLikeHandler = (context: PagesLikeContext) => Promise<Response> | Response;

const createContext = (
  request: Request,
  env: WorkerEnv,
  executionContext: ExecutionContext,
  params: WorkerRouteParams,
) => {
  const context: PagesLikeContext = {
    request,
    env,
    params,
    waitUntil: executionContext.waitUntil.bind(executionContext),
    next: async () => new Response('Not found', { status: 404 }),
    data: {},
    functionPath: '',
  };

  return context;
};

const callPagesHandler = (
  handler: PagesLikeHandler,
  request: Request,
  env: WorkerEnv,
  executionContext: ExecutionContext,
  params: WorkerRouteParams = {},
) => {
  return handler(createContext(request, env, executionContext, params));
};

export default {
  async fetch(request, env, executionContext) {
    const { pathname } = new URL(request.url);

    // Online mode's signaling: SFU session/datachannel setup and the room directory. The message
    // path itself never comes here — it runs host-to-client over the SFU.
    const onlineResponse = await handleOnlineSignaling(request, env, pathname);
    if (onlineResponse) return onlineResponse;

    // The same, for remote mics on Realtime game codes
    const remoteMicResponse = await handleRemoteMicSignaling(request, env, pathname);
    if (remoteMicResponse) return remoteMicResponse;

    if (pathname === '/unverified-songs' || pathname === '/shared-songs') {
      return callPagesHandler(unverifiedSongsOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/unverified-song' || pathname === '/shared-song') {
      return callPagesHandler(unverifiedSongOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/unverified-songs-admin' || pathname === '/shared-songs-admin') {
      return callPagesHandler(unverifiedSongsAdminOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/admin/unverified-songs' || pathname === '/admin/shared-songs') {
      return callPagesHandler(unverifiedSongsBrowserAdminOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/admin/unverified-song' || pathname === '/admin/shared-song') {
      return callPagesHandler(unverifiedSongBrowserAdminOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/song-quality-flags-admin') {
      return callPagesHandler(songQualityFlagsAdminOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    if (pathname === '/admin/song-quality-flags') {
      return callPagesHandler(
        songQualityFlagsBrowserAdminOnRequest as PagesLikeHandler,
        request,
        env,
        executionContext,
      );
    }

    if (pathname === '/leaderboard') {
      return request.method === 'GET' ? handleLeaderboardRead(request, env) : handleLeaderboardSubmit(request, env);
    }

    const boardEvent = eventFromBoardPath(pathname);
    if (boardEvent) {
      return handleEventLeaderboardRead(request, env, boardEvent);
    }

    if (pathname === '/leaderboard-song') {
      return handleSongLeaderboardRead(request, env);
    }

    if (pathname === '/leaderboard-admin') {
      return handleLeaderboardAdmin(request, env);
    }

    if (isSongSharingPath(pathname)) {
      return handleSongSharingWrite(request, env, pathname);
    }

    if (pathname === ADMIN_CATALOG_CHANGES_PATH) {
      return handleAdminCatalogChange(request, env);
    }

    if (pathname.startsWith(SONG_SHARING_ADMIN_PREFIX)) {
      return handleSongSharingAdmin(request, env, pathname);
    }

    if (pathname === '/proxy') {
      return callPagesHandler(proxyOnRequest as PagesLikeHandler, request, env, executionContext);
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<WorkerEnv>;
