/**
 * A timestamp from an imported row: a finite number or a numeric string.
 * `null`, booleans, empty strings and other junk are not timestamps. The
 * migration has always required a real time before recovering usage; the
 * import must not turn a missing one into the epoch.
 */
export declare function importTimestamp(value: unknown): number | undefined;
/** Key a non-step usage row by session and time, for import deduplication. */
export declare function usageKey(sessionID: unknown, at: unknown): string | undefined;
export type LegacyCompactionUsage = {
  sessionID: string;
  at: number;
  cost: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
};
/**
 * Older exports carried the compaction cost and tokens in `events.data`; the
 * schema no longer has that column. Recover the same fields the old migration
 * read, so a backup made by an older version still imports its totals.
 */
export declare function legacyCompactionUsage(
  row: Record<string, unknown>,
): LegacyCompactionUsage | undefined;
