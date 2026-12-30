export type SessionTokenStats = {
  /** Non-cached input tokens. */
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  /** input + cacheRead + output, the reference panel's total. */
  total: number;
};
export type SessionStats = {
  /** Top-level user prompts (轮). */
  prompts: number;
  /** Assistant messages, one per model call (步). */
  steps: number;
  /** Total model time, Σ(completed − created) over assistant messages. */
  modelMs: number;
  /** Total tool run time, Σ(completed − ran) over tool parts. */
  toolMs: number;
  /** Mean time to the first streamed token; absent without such samples. */
  ttftMs?: number;
  /** Mean generation rate in tok/s, output + reasoning over Σ(streamed − firstToken); absent without streamed samples. */
  tps?: number;
  /** Cache-hit share of all input, floored like the reference panel; absent without input. */
  cacheHitPct?: number;
  tokens: SessionTokenStats;
};
/**
 * Aggregates the stats of one session from OpenCode's local database. `undefined` when the
 * database is unreadable or the session has no rows, so a caller can hide the block silently.
 */
export declare function sessionStats(
  sessionID: string,
  dbPath?: string,
): Promise<SessionStats | undefined>;
