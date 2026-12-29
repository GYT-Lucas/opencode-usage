import type { Database } from "bun:sqlite";
/** Dump every table as NDJSON (`{"table": "...", "row": {...}}` per line). */
export declare function exportNdjson(db: Database): string;
/**
 * Load an `exportNdjson` dump back in. Rows are inserted with `OR IGNORE`, so
 * importing the same dump twice is harmless. Unknown tables and rows that are
 * not objects are rejected; a row that cannot fill a required column is
 * skipped rather than aborting the rest of the import. A column the row does
 * not carry is left to its default, the same way a hand-written insert is.
 *
 * Dumps written before the event payload was dropped still carry the
 * compaction cost and tokens there: a legacy event that imports successfully
 * gets the equivalent `usage` row, unless the dump or the database already has
 * one for the same session and time.
 */
export declare function importNdjson(db: Database, text: string): number;
