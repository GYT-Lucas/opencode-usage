import { Database } from "bun:sqlite";
/** Open (creating when needed) the stats database and apply the schema. */
export declare function openStatsDb(path: string): Database;
/**
 * Reader connection for the TUI: no schema, no migration, no write. It throws
 * when the database is absent or was never written by the recorder, so the
 * caller can say so instead of showing an empty panel.
 */
export declare function openStatsDbReadOnly(path: string): Database;
/**
 * Short-lived write connection for maintenance. The busy timeout is short on
 * purpose: a prune, wipe or vacuum that cannot take the lock must fail in front
 * of the user, not hold the recorder's response path for seconds.
 */
export declare function openStatsDbWrite(path: string): Database;
