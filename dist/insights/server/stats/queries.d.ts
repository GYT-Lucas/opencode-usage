import type { Database } from "bun:sqlite";
import type {
  FilterOption,
  LatencyStats,
  ModelUsage,
  Overview,
  Range,
  SessionUsage,
  TurnUsage,
  Usage,
} from "../../shared/lib/types.js";
export { MODEL_KEY_SEPARATOR, modelKey } from "../../shared/lib/usage.js";
export type {
  FilterOption,
  LatencyReport,
  LatencyStats,
  ModelUsage,
  Overview,
  ProviderUsage,
  Range,
  SessionUsage,
  TurnDrop,
  TurnUsage,
  Usage,
} from "../../shared/lib/types.js";
/**
 * Read side of the stats engine: every function takes an open database and
 * returns plain rows for the TUI panel, the report script and the NDJSON
 * exports. Aggregations stay in SQL; comparisons and percentiles that would
 * need window functions or custom SQLite builds are computed in JS.
 */
/**
 * Idle gap above which a cache reuse loss is attributed to provider-side
 * expiry rather than to a mid-session event. Heuristic: the empirical TTL
 * evidence view narrows this down with real observations.
 */
export declare const DEFAULT_TTL_HINT_MS: number;
/**
 * Panel filters. They narrow every aggregation to one model, one provider or
 * one session, and are applied with the same `WHERE` builder the range uses so
 * a filtered view and a drill-down agree.
 */
export type Filters = {
  /** Model id, variant excluded. */
  modelID?: string | undefined;
  /**
   * One model *and* its variant, as `modelKey` builds it (`m1#max`). A variant
   * is a different model to the provider, so a drill-down into one variant must
   * not pick up its family.
   */
  modelKey?: string | undefined;
  /**
   * The provider the model ran through, as OpenCode configured it
   * (`opencode-go`, `deepseek`, `deepinfra`). It is the identity every view
   * groups by: a gateway may re-route the request, but the upstream that
   * actually ran it is not observable.
   */
  provider?: string | undefined;
  /**
   * One session, exactly. Used by the `session` range and by the overview's
   * "this session" block, which must not pick up the steps of every other
   * session that happened to run after it started.
   */
  sessionID?: string | undefined;
};
/**
 * What the selection costs: charged money plus the list-price estimate of the
 * steps the host reported as free. Display code marks the estimated part.
 */
export declare function spend(usage: Pick<Usage, "cost" | "listCost">): number;
/** True when at least one step in the aggregate is an estimate. */
export declare function hasEstimate(usage: Pick<Usage, "listCost">): boolean;
/**
 * The recorded totals of one session: every assistant step plus the host's
 * non-step usage (compaction/title). It is the same aggregate `overview`
 * reports for a session, and feeds the Desktop badge and the Turns insights
 * summary.
 */
export declare function sessionTotalsOf(db: Database, sessionID: string): Usage;
/**
 * Money the host reported with no assistant step behind it: a compaction
 * summary or a generated title. It is part of the session's own cost, so the
 * totals that claim to describe a session include it.
 */
export type OtherUsage = {
  /** Host usage records behind the number. */
  entries: number;
  cost: number;
};
export declare const EMPTY_OTHER: OtherUsage;
/** Non-step usage in the selection. */
export declare function otherUsage(
  db: Database,
  range?: Range | undefined,
  filters?: Filters | undefined,
): OtherUsage;
/** Non-step usage per session, for the session rows. */
export declare function otherUsageBySession(
  db: Database,
  range?: Range | undefined,
  filters?: Filters | undefined,
): Map<string, OtherUsage>;
export type OtherUsageRow = {
  sessionID: string;
  at: number;
  cost: number;
};
/**
 * Non-step usage as one row per host record, so calendar buckets can fold it
 * into their periods with the same local-time rule the steps use.
 */
export declare function otherUsageRows(
  db: Database,
  range?: Range | undefined,
  filters?: Filters | undefined,
): OtherUsageRow[];
export declare const STEP_TIME = "COALESCE(created_at, recorded_at)";
/** Human label of a model key or a model id and variant. */
export declare function modelLabel(modelID: string, variant: string | undefined): string;
/**
 * `WHERE` for a range plus the panel filters. Shared with the analysis layer so
 * a filtered view and a drill-down agree on what is in scope. `prefix` qualifies
 * the filter columns; a query that joins another table must pass its `steps`
 * alias (`"st."`), or a column the two tables share is ambiguous.
 */
export declare function buildWhere(
  range: Range | undefined,
  filters?: Filters | undefined,
  column?: string,
  prefix?: string,
): {
  where: string;
  params: (string | number)[];
};
/**
 * Share of the whole prompt that came from the cache. The denominator is what
 * the provider saw: cache reads, fresh input and cache writes.
 */
export declare function cacheHitRatio(
  usage: Pick<Usage, "input" | "cached" | "cacheWrite">,
): number | undefined;
export declare function overview(db: Database, range?: Range, filters?: Filters): Overview;
/**
 * Usage per model, each with the providers that served it. This is the view
 * that answers "through which provider is this model actually coming, over the
 * selected period".
 */
export declare function models(db: Database, range?: Range, filters?: Filters): ModelUsage[];
/**
 * Every bucket a provider bills for: the whole prompt (fresh input, cache
 * reads and writes) plus visible output and reasoning. Leaving `cacheWrite`
 * or `reasoning` out ranked a model with heavy cache writes or thinking below
 * one with more visible output, which is not what "most tokens" means.
 */
export type TimelineBucket = {
  at: number;
} & Usage;
/** Usage aggregated into fixed time buckets (for example one hour or day). */
export declare function timeline(
  db: Database,
  range: Range | undefined,
  bucketMs: number,
): TimelineBucket[];
/** Nearest-rank percentile over an unsorted sample. */
export declare function percentile(values: readonly number[], p: number): number | undefined;
export declare function latencyStats(values: number[]): LatencyStats;
export declare function sessions(
  db: Database,
  options?: {
    range?: Range;
    filters?: Filters;
    limit?: number;
    sessionIDs?: readonly string[];
  },
): SessionUsage[];
/** Sessions whose parent is `parentID`: the subagents of one session. */
export declare function childSessionIDs(db: Database, parentID: string): string[];
/** Session usage rows for a specific set of sessions (subagent rollups). */
export declare function sessionUsageOf(
  db: Database,
  sessionIDs: readonly string[],
  filters?: Filters,
): SessionUsage[];
/**
 * Finished turns, newest first. Steps belong to the newest prompt recorded at or
 * before them; a turn whose last step asked for tools is dropped, because it is
 * still running — the same rule the telemetry line follows.
 *
 * For one session the read is bounded by a window of the newest prompts. The
 * window grows until it holds `limit` finished turns: a prompt can be empty
 * (the host records a synthetic system-reminder next to the user prompt) and
 * the newest turn can still be running, so a fixed one-prompt margin is not
 * enough. `complete` means the window covers every prompt of the session.
 */
export declare function turns(
  db: Database,
  options?: {
    sessionID?: string | undefined;
    range?: Range | undefined;
    filters?: Filters | undefined;
    limit?: number | undefined;
  },
): TurnUsage[];
/** Distinct models and providers, most used first. */
export declare function filterOptions(db: Database): {
  models: FilterOption[];
  providers: FilterOption[];
};
