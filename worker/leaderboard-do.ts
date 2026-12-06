import { DurableObject } from 'cloudflare:workers';

// Relative import on purpose: the `~` alias is only configured for the app build, not the Worker one
import {
  LEADERBOARD_EVENTS,
  LeaderboardEvent,
  MAX_GLOBAL_BOARD_TOLERANCE,
  SONG_BOARD_NEIGHBOURS,
  SONG_BOARD_SIZE,
} from '../src/modules/leaderboard/consts';
import {
  AdminBoardEntry,
  BOARD_KV_KEY,
  BoardEntry,
  BoardResponse,
  eventBoardKvKey,
  LeaderboardSubmission,
  SongBoardResponse,
} from '../src/modules/leaderboard/types';
import { leaderboardEvents } from './leaderboard-events';

export interface LeaderboardDurableObjectEnv {
  LEADERBOARD_KV?: KVNamespace;
}

/**
 * How far back the global board on the main menu looks. Rows older than this stop being ranked
 * there; they are not deleted, and the per-song boards keep them.
 */
export const GLOBAL_BOARD_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * How long the sung frequency records are kept. The blobs are the only large thing stored — a row
 * is a couple of hundred bytes, a blob up to 256 KB — and nothing reads them yet, so they are the
 * part that expires. The rows themselves are kept indefinitely, which is what makes the per-song
 * boards all-time.
 */
export const NOTES_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

/** How many rows the projection keeps. Every accepted submission is stored regardless. */
export const BOARD_SIZE = 50;

const ALARM_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Both tables hold one row per (client, song, version, name, difficulty) - per event too in `event_records`. */
type RecordsTable = 'records' | 'event_records';

/**
 * Trimmed, casefolded, whitespace-collapsed. Part of the dedupe key, so a player who re-sings a
 * song under the same name replaces their row instead of adding one.
 */
export const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

interface RecordRow {
  id: string;
  name: string;
  country: string | null;
  score: number;
  artist: string;
  title: string;
  song_id: string;
  tolerance: number;
  instrumental: number;
  created_at: number;
}

interface AdminRecordRow {
  mode: string;
  track_index: number;
  song_last_update: string | null;
  original_score: number | null;
}

const toBoardEntry = (row: RecordRow): BoardEntry => ({
  name: row.name,
  country: row.country,
  score: row.score,
  artist: row.artist,
  title: row.title,
  songId: row.song_id,
  tolerance: row.tolerance,
  ...(row.instrumental ? { instrumental: true as const } : {}),
  createdAt: row.created_at,
});

interface PlayerKeyRow {
  client_id: string;
  song_id: string;
  instrumental: number;
  name_normalized: string;
  tolerance: number;
}

/** The dedupe key both tables share: one row per player, song, version and difficulty. */
const PLAYER_KEY_COLUMNS = 'client_id, song_id, instrumental, name_normalized, tolerance';
const PLAYER_KEY_MATCH = 'client_id = ? AND song_id = ? AND instrumental = ? AND name_normalized = ? AND tolerance = ?';
const playerKey = (row: PlayerKeyRow) => [
  row.client_id,
  row.song_id,
  row.instrumental,
  row.name_normalized,
  row.tolerance,
];

/** A duplicate song (`from`) dropped from the library in favour of `to`, whose artist and title the rows take. */
export interface SongMerge {
  from: string;
  to: string;
  artist: string;
  title: string;
}

export interface SubmitResult {
  accepted: boolean;
  /** `false` when an equal or better score for the same (client, song, name, difficulty) already exists. */
  reason?: 'lower-score' | 'invalid';
}

export class LeaderboardBoard extends DurableObject<LeaderboardDurableObjectEnv> {
  private get sql() {
    return this.ctx.storage.sql;
  }

  constructor(ctx: DurableObjectState, env: LeaderboardDurableObjectEnv) {
    super(ctx, env);

    ctx.blockConcurrencyWhile(async () => {
      this.createSchema();

      if (this.syncEventRecords() > 0) await this.rebuildProjection();

      if ((await ctx.storage.getAlarm()) === null) {
        await ctx.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS);
      }
    });
  }

  private createSchema() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS records (
        id               TEXT PRIMARY KEY,
        client_id        TEXT NOT NULL,
        song_id          TEXT NOT NULL,
        artist           TEXT NOT NULL,
        title            TEXT NOT NULL,
        song_last_update TEXT,
        name             TEXT NOT NULL,
        name_normalized  TEXT NOT NULL,
        country          TEXT,
        score            INTEGER NOT NULL,
        tolerance        INTEGER NOT NULL,
        mode             TEXT NOT NULL,
        track_index      INTEGER NOT NULL,
        input_lag        INTEGER NOT NULL,
        notes_hash       TEXT NOT NULL,
        created_at       INTEGER NOT NULL
      );
    `);
    // One row per difficulty, so a higher Easy run cannot replace the Medium row the global board shows.
    // Every existing row already satisfies the wider key, so swapping the index needs no data migration
    this.sql.exec(`DROP INDEX IF EXISTS records_dedupe;`);
    const columns = this.sql.exec<{ name: string }>(`PRAGMA table_info(records)`).toArray();
    // Score before an admin correction, kept so a correction can be reverted
    if (!columns.some(({ name }) => name === 'original_score')) {
      this.sql.exec(`ALTER TABLE records ADD COLUMN original_score INTEGER;`);
    }
    // Runs sung to the instrumental video are ranked as a song of their own, so a player can hold one row of each.
    // Existing rows are all originals (0), so the wider key needs no data migration either
    if (!columns.some(({ name }) => name === 'instrumental')) {
      this.sql.exec(`ALTER TABLE records ADD COLUMN instrumental INTEGER NOT NULL DEFAULT 0;`);
    }
    this.sql.exec(`DROP INDEX IF EXISTS records_dedupe_by_tolerance;`);
    this.sql.exec(
      `CREATE UNIQUE INDEX IF NOT EXISTS records_dedupe_by_version ON records (client_id, song_id, instrumental, name_normalized, tolerance);`,
    );
    this.sql.exec(`CREATE INDEX IF NOT EXISTS records_score ON records (score DESC);`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS records_created_at ON records (created_at);`);
    // Covers all three per-song queries — the count, the rank, and the window — in the order they
    // read. Rows are never deleted now, so these run over a table that only grows.
    this.sql.exec(`DROP INDEX IF EXISTS records_song_board;`);
    this.sql.exec(
      `CREATE INDEX IF NOT EXISTS records_song_version_board ON records (song_id, instrumental, tolerance, score DESC, created_at ASC);`,
    );
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS notes (
        record_id TEXT PRIMARY KEY REFERENCES records (id),
        blob      BLOB NOT NULL
      );
    `);
    // Event boards keep their own best per player and song, so a better run from before an event
    // started (kept in `records`) does not stop a later one from counting there
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS event_records (
        id               TEXT PRIMARY KEY,
        event            TEXT NOT NULL,
        client_id        TEXT NOT NULL,
        song_id          TEXT NOT NULL,
        instrumental     INTEGER NOT NULL,
        artist           TEXT NOT NULL,
        title            TEXT NOT NULL,
        name             TEXT NOT NULL,
        name_normalized  TEXT NOT NULL,
        country          TEXT,
        score            INTEGER NOT NULL,
        tolerance        INTEGER NOT NULL,
        created_at       INTEGER NOT NULL
      );
    `);
    this.sql.exec(
      `CREATE UNIQUE INDEX IF NOT EXISTS event_records_dedupe ON event_records (event, client_id, song_id, instrumental, name_normalized, tolerance);`,
    );
  }

  /**
   * Copies the best eligible `records` row of every player onto each event board. Runs on start, so
   * a song added to an event brings its runs since the event's start along on the deploy that adds
   * it. Only ever raises a score. Returns the number of rows written.
   */
  private syncEventRecords(): number {
    let written = 0;
    for (const { event, start, songIds } of leaderboardEvents) {
      written += this.sql
        .exec(
          `INSERT INTO event_records (id, event, client_id, song_id, instrumental, artist, title, name, name_normalized,
             country, score, tolerance, created_at)
           SELECT lower(hex(randomblob(16))), ?, client_id, song_id, instrumental, artist, title, name, name_normalized,
             country, score, tolerance, created_at
           FROM records
           WHERE created_at >= ? AND song_id IN (SELECT value FROM json_each(?))
           ON CONFLICT (event, client_id, song_id, instrumental, name_normalized, tolerance) DO UPDATE SET
             artist = excluded.artist, title = excluded.title, name = excluded.name, country = excluded.country,
             score = excluded.score, created_at = excluded.created_at
           WHERE excluded.score > event_records.score
           RETURNING id`,
          event,
          start,
          JSON.stringify(songIds),
        )
        .toArray().length;
    }

    return written;
  }

  /**
   * Keeps the higher of the stored and submitted run on every event board the run counts for.
   * `true` when any of them took it.
   */
  private submitEvents(submission: LeaderboardSubmission, name: string, nameNormalized: string, createdAt: number) {
    let accepted = false;
    for (const { event, start, songIdSet } of leaderboardEvents) {
      if (createdAt < start || !songIdSet.has(submission.songId)) continue;

      accepted =
        this.sql
          .exec(
            `INSERT INTO event_records (id, event, client_id, song_id, instrumental, artist, title, name, name_normalized,
               country, score, tolerance, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (event, client_id, song_id, instrumental, name_normalized, tolerance) DO UPDATE SET
               artist = excluded.artist, title = excluded.title, name = excluded.name, country = excluded.country,
               score = excluded.score, created_at = excluded.created_at
             WHERE excluded.score > event_records.score
             RETURNING id`,
            crypto.randomUUID(),
            event,
            submission.clientId,
            submission.songId,
            submission.instrumental === true ? 1 : 0,
            submission.artist,
            submission.title,
            name,
            nameNormalized,
            submission.country,
            submission.score,
            submission.tolerance,
            createdAt,
          )
          .toArray().length > 0 || accepted;
    }

    return accepted;
  }

  /**
   * Stores one submission, keeping the higher score for a repeated (client, song, version, name, difficulty), and
   * rebuilds the KV projections. A run that counts for an event is kept on that event's board too,
   * compared only with the player's runs there - accepted when any board took it. Rate limiting is not handled here — it lives entirely in the
   * binding at the Worker edge.
   */
  async submit(submission: LeaderboardSubmission, notesBlob: Uint8Array): Promise<SubmitResult> {
    const name = submission.name.trim();
    const nameNormalized = normalizeName(submission.name);

    if (!name || !nameNormalized || !submission.clientId || !submission.songId || !Number.isFinite(submission.score)) {
      return { accepted: false, reason: 'invalid' };
    }
    const instrumental = submission.instrumental === true ? 1 : 0;

    const existing = this.sql
      .exec<{ id: string; score: number }>(
        `SELECT id, score FROM records
         WHERE client_id = ? AND song_id = ? AND instrumental = ? AND name_normalized = ? AND tolerance = ?`,
        submission.clientId,
        submission.songId,
        instrumental,
        nameNormalized,
        submission.tolerance,
      )
      .toArray()[0];

    const createdAt = submission.playedAt ?? Date.now();
    const eventAccepted = this.submitEvents(submission, name, nameNormalized, createdAt);

    if (existing && existing.score >= submission.score) {
      if (!eventAccepted) return { accepted: false, reason: 'lower-score' };

      await this.rebuildProjection();
      return { accepted: true };
    }

    const id = existing?.id ?? crypto.randomUUID();

    if (existing) {
      this.sql.exec(
        `UPDATE records SET artist = ?, title = ?, song_last_update = ?, name = ?, country = ?, score = ?,
           tolerance = ?, mode = ?, track_index = ?, input_lag = ?, notes_hash = ?, created_at = ?,
           original_score = NULL
         WHERE id = ?`,
        submission.artist,
        submission.title,
        submission.songLastUpdate,
        name,
        submission.country,
        submission.score,
        submission.tolerance,
        submission.mode,
        submission.trackIndex,
        submission.inputLag,
        submission.notesHash,
        createdAt,
        id,
      );
      this.sql.exec(`DELETE FROM notes WHERE record_id = ?`, id);
    } else {
      this.sql.exec(
        `INSERT INTO records (id, client_id, song_id, instrumental, artist, title, song_last_update, name,
           name_normalized, country, score, tolerance, mode, track_index, input_lag, notes_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        submission.clientId,
        submission.songId,
        instrumental,
        submission.artist,
        submission.title,
        submission.songLastUpdate,
        name,
        nameNormalized,
        submission.country,
        submission.score,
        submission.tolerance,
        submission.mode,
        submission.trackIndex,
        submission.inputLag,
        submission.notesHash,
        createdAt,
      );
    }

    // A backfilled run has no notes to keep
    if (notesBlob.byteLength > 0) {
      this.sql.exec(`INSERT INTO notes (record_id, blob) VALUES (?, ?)`, id, notesBlob);
    }

    await this.rebuildProjection();

    return { accepted: true };
  }

  /**
   * Top {@link BOARD_SIZE} rows of the retention window, in public shape. Never selects `notes`.
   *
   * The difficulty filter is not only about rows submitted before the rule existed — the admin
   * listing still shows everything, so the board is where "Medium or harder" has to hold.
   *
   * Rows are kept per difficulty, but the global board ranks a player once per song — their best run
   * on Hard or Medium — so a song sung on both does not take two places. The instrumental counts as a
   * song of its own, so it can take a second one.
   */
  projection(): BoardResponse {
    return this.topRows('records', '', [], Date.now() - GLOBAL_BOARD_WINDOW_MS);
  }

  /** An event board: ranked like {@link projection}, over every run of the event since its start rather than a window. */
  eventProjection(event: LeaderboardEvent): BoardResponse {
    return this.topRows('event_records', 'event = ? AND', [event], LEADERBOARD_EVENTS[event].start);
  }

  private topRows(table: RecordsTable, scope: string, scopeParams: string[], since: number): BoardResponse {
    const rows = this.sql
      .exec<RecordRow>(
        `SELECT id, name, country, score, artist, title, song_id, tolerance, instrumental, created_at
         FROM (
           SELECT *, ROW_NUMBER() OVER (
             PARTITION BY client_id, song_id, instrumental, name_normalized ORDER BY score DESC, created_at ASC
           ) AS song_rank
           FROM ${table} WHERE ${scope} created_at >= ? AND tolerance <= ?
         )
         WHERE song_rank = 1 ORDER BY score DESC, created_at ASC LIMIT ?`,
        ...scopeParams,
        since,
        MAX_GLOBAL_BOARD_TOLERANCE,
        BOARD_SIZE,
      )
      .toArray();

    return { generatedAt: Date.now(), entries: rows.map(toBoardEntry) };
  }

  /**
   * The board for one song at one difficulty, plus where a given score would land on it.
   *
   * Unlike {@link projection} this is read straight off the Durable Object — there is no KV
   * projection to serve it from. A projection per (song, difficulty) would be thousands of KV
   * values rewritten on every submission, and the read happens once per finished song rather than
   * on every main-menu load, so the DO read is the cheaper side of that trade.
   *
   * All-time, with no date window: a song's board is not a leaderboard anyone races weekly, and
   * cutting it to a fortnight would empty it for every song nobody happened to sing lately.
   *
   * Difficulty is an exact match, not `<=`: a wider pitch window is a different game, so Medium
   * rows would flatter a Hard singer and vice versa. The vocal track is deliberately ignored. The
   * instrumental is a board of its own, as singing without the vocals to follow is a different game too.
   */
  songBoard(songId: string, tolerance: number, score: number | null, instrumental = false): SongBoardResponse {
    const version = instrumental ? 1 : 0;
    const total =
      this.sql
        .exec<{ count: number }>(
          `SELECT COUNT(*) AS count FROM records WHERE song_id = ? AND instrumental = ? AND tolerance = ?`,
          songId,
          version,
          tolerance,
        )
        .toArray()[0]?.count ?? 0;

    // `>=`, not `>`: a submitted tie gets a later `created_at` and so sorts behind the row that got
    // there first, which is the order the board itself would put it in. The cost is that a score
    // already on the board is ranked one place below where it sits — the caller is asking where a
    // score *would* land, and it is answered before the submission goes out.
    const position =
      score === null
        ? null
        : (this.sql
            .exec<{ count: number }>(
              `SELECT COUNT(*) AS count FROM records WHERE song_id = ? AND instrumental = ? AND tolerance = ? AND score >= ?`,
              songId,
              version,
              tolerance,
              score,
            )
            .toArray()[0]?.count ?? 0) + 1;

    /*
     * With a score to place, the window is the rows either side of it rather than the top of the
     * board: `position` splits the table at index `position - 1`, so `SONG_BOARD_NEIGHBOURS` rows
     * before that index are above the player and the same number from it are below. Being told you
     * are 4,000th under a list of people you will never catch says nothing; your neighbours do.
     */
    const [offset, limit] =
      position === null
        ? [0, SONG_BOARD_SIZE]
        : [Math.max(0, position - 1 - SONG_BOARD_NEIGHBOURS), SONG_BOARD_NEIGHBOURS * 2];

    const rows = this.sql
      .exec<RecordRow>(
        `SELECT id, name, country, score, artist, title, song_id, tolerance, instrumental, created_at
         FROM records WHERE song_id = ? AND instrumental = ? AND tolerance = ?
         ORDER BY score DESC, created_at ASC LIMIT ? OFFSET ?`,
        songId,
        version,
        tolerance,
        limit,
        offset,
      )
      .toArray();

    return { entries: rows.map(toBoardEntry), total, startPosition: offset + 1, position };
  }

  /** Every stored row, newest first, including ids. Authenticated admin use only. */
  listForAdmin(): AdminBoardEntry[] {
    return this.sql
      .exec<RecordRow & AdminRecordRow>(
        `SELECT id, name, country, score, artist, title, song_id, tolerance, instrumental, created_at, mode, track_index,
           song_last_update, original_score
         FROM records ORDER BY created_at DESC`,
      )
      .toArray()
      .map((row) => ({
        id: row.id,
        ...toBoardEntry(row),
        mode: row.mode,
        trackIndex: row.track_index,
        songLastUpdate: row.song_last_update,
        originalScore: row.original_score,
      }));
  }

  /**
   * Overwrites scores by row id, for correcting rows after a scoring bug. Unknown ids are skipped.
   * The score from before the first correction stays in `original_score`, even across repeated corrections.
   * The same run on the event boards (same player key, score and timestamp) is corrected with it.
   */
  async updateScores(scores: Array<{ id: string; score: number }>): Promise<{ updated: number }> {
    let updated = 0;
    for (const { id, score } of scores) {
      const [row] = this.sql
        .exec<PlayerKeyRow & { score: number; created_at: number }>(
          `SELECT ${PLAYER_KEY_COLUMNS}, score, created_at FROM records WHERE id = ?`,
          id,
        )
        .toArray();
      if (!row) continue;

      this.sql.exec(
        `UPDATE records SET original_score = COALESCE(original_score, score), score = ? WHERE id = ?`,
        score,
        id,
      );
      this.sql.exec(
        `UPDATE event_records SET score = ? WHERE ${PLAYER_KEY_MATCH} AND score = ? AND created_at = ?`,
        score,
        ...playerKey(row),
        row.score,
        row.created_at,
      );
      updated += 1;
    }

    await this.rebuildProjection();

    return { updated };
  }

  /**
   * Moves every row of a dropped duplicate song onto the song it was merged into. A player with rows on
   * both songs (same client, version, name and difficulty) keeps only their higher score. Idempotent.
   */
  async mergeSongs(merges: SongMerge[]): Promise<{ moved: number; dropped: number }> {
    const result = this.mergeSongsIn('records', merges);
    for (const { event } of leaderboardEvents) this.mergeSongsIn('event_records', merges, event);
    // A run moved onto an event song has no event row yet
    this.syncEventRecords();

    await this.rebuildProjection();

    return result;
  }

  /** With an `event`, only that event's rows of `event_records` - each event dedupes on its own. */
  private mergeSongsIn(table: RecordsTable, merges: SongMerge[], event?: string): { moved: number; dropped: number } {
    const scope = event === undefined ? '' : ' AND event = ?';
    const scopeParams = event === undefined ? [] : [event];
    let moved = 0;
    let dropped = 0;
    const mergeByFrom = new Map(merges.map((merge) => [merge.from, merge]));
    // Follows chains (a → b, b → c) so every row lands on the final song whatever the order; null on loops
    const finalMerge = (merge: SongMerge) => {
      const seen = new Set([merge.from]);
      let current = merge;
      while (mergeByFrom.has(current.to)) {
        if (seen.has(current.to)) return null;
        seen.add(current.to);
        current = mergeByFrom.get(current.to)!;
      }
      return current;
    };

    for (const merge of merges) {
      const target = finalMerge(merge);
      if (!target || merge.from === target.to) continue;
      const { from } = merge;
      const { to, artist, title } = target;

      const rows = this.sql
        .exec<{
          id: string;
          client_id: string;
          instrumental: number;
          name_normalized: string;
          tolerance: number;
          score: number;
        }>(
          `SELECT id, client_id, instrumental, name_normalized, tolerance, score FROM ${table} WHERE song_id = ?${scope}`,
          from,
          ...scopeParams,
        )
        .toArray();

      for (const row of rows) {
        const existing = this.sql
          .exec<{ id: string; score: number }>(
            `SELECT id, score FROM ${table}
             WHERE client_id = ? AND song_id = ? AND instrumental = ? AND name_normalized = ? AND tolerance = ?${scope}`,
            row.client_id,
            to,
            row.instrumental,
            row.name_normalized,
            row.tolerance,
            ...scopeParams,
          )
          .toArray()[0];

        const loser = existing && (existing.score >= row.score ? row.id : existing.id);
        if (loser) {
          if (table === 'records') this.sql.exec(`DELETE FROM notes WHERE record_id = ?`, loser);
          this.sql.exec(`DELETE FROM ${table} WHERE id = ?`, loser);
          dropped += 1;
        }
        if (loser !== row.id) {
          this.sql.exec(
            `UPDATE ${table} SET song_id = ?, artist = ?, title = ? WHERE id = ?`,
            to,
            artist,
            title,
            row.id,
          );
          moved += 1;
        }
      }
    }

    return { moved, dropped };
  }

  /** Also drops the player's event rows for the same song, version and difficulty - deleting is moderation. */
  async deleteRow(id: string): Promise<boolean> {
    const [existing] = this.sql
      .exec<PlayerKeyRow>(`SELECT ${PLAYER_KEY_COLUMNS} FROM records WHERE id = ?`, id)
      .toArray();

    if (!existing) return false;

    this.sql.exec(`DELETE FROM notes WHERE record_id = ?`, id);
    this.sql.exec(`DELETE FROM records WHERE id = ?`, id);
    this.sql.exec(`DELETE FROM event_records WHERE ${PLAYER_KEY_MATCH}`, ...playerKey(existing));

    await this.rebuildProjection();

    return true;
  }

  /**
   * Rebuilds the KV projection from the rows as they stand. Nothing else needs this — every write
   * path rebuilds on its own — but a change to what `projection()` selects (a new filter, a new
   * board size) only reaches the public board on the next write or the daily alarm, and this is
   * the way to apply it on deploy instead of waiting a day. Re-syncs the event boards first.
   */
  async rebuild(): Promise<{ entries: number }> {
    this.syncEventRecords();
    await this.rebuildProjection();

    return { entries: this.projection().entries.length };
  }

  async alarm() {
    const cutoff = Date.now() - NOTES_RETENTION_MS;

    // Only the blobs expire. The rows stay: the per-song boards are all-time, and the global board
    // does its own windowing in `projection()` rather than relying on rows being gone.
    this.sql.exec(`DELETE FROM notes WHERE record_id IN (SELECT id FROM records WHERE created_at < ?)`, cutoff);
    this.sql.exec(`DELETE FROM notes WHERE record_id NOT IN (SELECT id FROM records)`);

    await this.rebuildProjection();
    await this.ctx.storage.setAlarm(Date.now() + ALARM_INTERVAL_MS);
  }

  private async rebuildProjection() {
    const kv = this.env.LEADERBOARD_KV;
    if (!kv) return;

    try {
      await Promise.all([
        kv.put(BOARD_KV_KEY, JSON.stringify(this.projection())),
        ...leaderboardEvents.map(({ event }) =>
          kv.put(eventBoardKvKey(event), JSON.stringify(this.eventProjection(event))),
        ),
      ]);
    } catch (error) {
      // KV allows one write per second per key and 429s the rest. The record itself is already
      // committed to SQLite, which is the source of truth — failing the whole submission over a
      // projection that the next accepted write (or the daily alarm) rebuilds anyway would throw
      // away the row for no gain. The board is at most one submission stale until then.
      console.error('Failed to write the leaderboard projection to KV', error);
    }
  }
}
