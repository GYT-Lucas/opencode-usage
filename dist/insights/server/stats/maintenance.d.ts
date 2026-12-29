import type { Database } from "bun:sqlite";
import type { PriceRef, PriceTokens } from "../../shared/lib/pricing.js";
import type { BackfillResult, DbInfo, PruneResult, WipeResult } from "../../shared/lib/types.js";
import { type TableName } from "./db.js";
export type {
  BackfillResult,
  DbInfo,
  PruneResult,
  TableSize,
  WipeResult,
} from "../../shared/lib/types.js";
export declare function dbInfo(db: Database, path: string, now?: number): DbInfo;
/**
 * Delete recorded usage older than `cutoff`. Steps, their prompts and the
 * compaction events that explain their cache losses go together: a compaction
 * that no step references answers nothing.
 */
export declare function pruneOlderThan(db: Database, cutoff: number): PruneResult;
/**
 * Delete every recorded row, keeping only the schema metadata. Sessions go
 * with the history they describe: a session with no step is a heading no view
 * can explain. Batched like a prune, so the recorder can interleave.
 */
export declare function wipeAll(db: Database): WipeResult;
/** Reclaim the space a prune freed. Returns the bytes the database lost. */
export declare function vacuum(
  db: Database,
  path: string,
): {
  before: number;
  after: number;
  freed: number;
};
/** True when the database carries the list-price column. */
export declare function hasListCost(db: Database): boolean;
/**
 * Price historical steps the host recorded at $0. The price is today's catalog,
 * not the one in force when the step ran, so this is explicitly user-triggered.
 * A step whose model has no price is left NULL for a later run.
 */
export declare function backfillListCost(
  db: Database,
  price: (ref: PriceRef, tokens: PriceTokens) => number | undefined,
): BackfillResult;
export type { TableName };
