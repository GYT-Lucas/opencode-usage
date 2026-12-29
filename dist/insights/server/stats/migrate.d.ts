import type { Database } from "bun:sqlite";
/**
 * Bring an existing file up to date. The transaction keeps a failed run from
 * leaving a file that is neither the old schema nor the new one; every step is
 * idempotent for the retry.
 */
export declare function migrate(db: Database): void;
