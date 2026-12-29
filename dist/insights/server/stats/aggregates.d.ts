/**
 * The analysis layer: the reports the panel and the CLI show.
 *
 * Two shapes, chosen by measurement rather than taste:
 *
 * 1. **Aggregates in SQLite** — totals, counts, distinct values. `coverageOf`
 *    and the filter pickers never move a row into JavaScript.
 * 2. **Narrow rows plus arithmetic in JS** — percentiles, pair rules, calendar
 *    buckets. SQLite's window functions cost about 17 µs per row per report
 *    here (a sort plus a materialisation), while reading the four to twelve
 *    columns a report actually needs costs 1–4 µs per row. The percentiles and
 *    the pair comparisons are therefore computed over lean projections: on the
 *    audit's 120k-step database a whole view costs a few hundred milliseconds,
 *    and on a normal one it is instant.
 *
 * The rules are not restated here. Cache reuse, idle gaps and the noise
 * threshold come from `core.ts` — the same functions the live line uses — so
 * the panel and the line can never disagree about what a cache loss is.
 * `test/reports.test.ts` holds every report to those rules.
 */
import type { Database } from "bun:sqlite";
import type {
  CacheDropRow,
  CacheStats,
  CoverageReport,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  PeriodGranularity,
  PeriodRow,
  ProviderRow,
  ProviderSummary,
  Range,
  SwitchRow,
  TtlEvidenceRow,
} from "../../shared/lib/types.js";
import { type Filters, type OtherUsageRow } from "./queries.js";
export type {
  CacheDropRow,
  CacheStats,
  CoverageReport,
  DropReason,
  GapBucket,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  LatencyStats,
  PeriodGranularity,
  PeriodRow,
  ProviderReuseRow,
  ProviderRow,
  ProviderSummary,
  SwitchRow,
  TtlEvidenceRow,
} from "../../shared/lib/types.js";
/** The step's own clock, the expression the `steps_at` index covers. */
export declare const STEP_AT = "COALESCE(created_at, recorded_at)";
type Options = {
  range?: Range | undefined;
  filters?: Filters | undefined;
};
/** One recorded step, as the reports read it. */
export type StepRow = {
  messageID: string;
  sessionID: string;
  providerID: string | undefined;
  modelID: string | undefined;
  variant: string | undefined;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost: number;
  createdAt: number | undefined;
  firstTokenAt: number | undefined;
  streamedAt: number | undefined;
  completedAt: number | undefined;
  /** `COALESCE(created_at, recorded_at)`: the ordering time of the step. */
  at: number;
  /** Set on the single step loaded before the range, as a reference. */
  boundary?: boolean | undefined;
};
/**
 * A step as the pair reports read it. Their projection leaves the generated
 * tokens out (nothing they compute sums them), and the type says so: an
 * aggregate that reads `output` cannot be handed a pair row by mistake.
 */
export type PairRow = Omit<StepRow, "output" | "reasoning">;
/** The steps of the range, narrow. Ordering is only paid for where it is read. */
export declare function stepRows(db: Database, options?: Options): StepRow[];
/**
 * The steps of the range plus, for every session with a step inside it, the one
 * step before the range: the pair reports compare a step with the one that
 * preceded it, so the first step of a range has to see it.
 *
 * The boundary is one seek per session on the `(session_id, time)` index — a
 * few milliseconds for a far wider history — never the whole history of the
 * sessions in range.
 */
export declare function cachePairs(db: Database, options?: Options): PairRow[];
/**
 * What the panel cannot answer honestly: how many steps lack a model, and how
 * many never settled. A zero in the switch counts means "never switched" only
 * when this coverage is complete.
 */
export declare function coverageOf(db: Database, options?: Options): CoverageReport;
/** The steps a latency report is built from. It reads no generated tokens. */
type GroupedRow = StepRow;
/** The timings of the range: one read, shared by the overall report and the groups. */
export declare function timingRows(db: Database, options?: Options): GroupedRow[];
/** Overall wall, streaming, TTFT and throughput percentiles. */
export declare function latencyOf(rows: readonly StepRow[]): LatencyReport;
export type Dimension = "model" | "provider";
/** Wall, streaming, TTFT and throughput percentiles per group. */
export declare function latencyGroupsOf(rows: readonly StepRow[], by: Dimension): LatencyGroupRow[];
/** Reuse of the prompt cache over the range, as one row. */
export declare function cacheStatsOf(db: Database, options?: Options): CacheStats;
export type CacheModelRow = {
  modelID: string;
  variant: string | undefined;
  cache: CacheStats;
};
/**
 * Reuse of the prompt cache per model, most cached first, over the steps of the
 * range. A boundary step is not part of the range, so it is left out.
 */
export declare function cacheStatsByModel(rows: readonly PairRow[]): CacheModelRow[];
export type SwitchReport = {
  rows: SwitchRow[];
  totals: {
    pairs: number;
    changes: number;
    cacheLost: number;
    cacheLostEvents: number;
  };
};
/**
 * Switches between consecutive steps of a session, by the two dimensions that
 * decide which cache holds the work: the model (with its variant) and the
 * provider.
 *
 * A switch is not by itself a fault — it is usually the user choosing another
 * model — so the report only names a cost where one is measurable: a provider
 * switch that leaves the model intact forfeits the cache the previous provider
 * held. A model switch has no measurable cost by definition, because two models
 * never share a cache to lose.
 */
export declare function switchesOf(rows: readonly PairRow[]): SwitchReport;
/**
 * Idle-gap buckets. The cache cliff sits in the 15–60m window, so that hour is
 * split in four: the coarse buckets would fold a TTL boundary into one row.
 */
export declare const GAP_BUCKETS: ReadonlyArray<readonly [string, number, number | undefined]>;
/**
 * How long an idle gap the prompt cache survives, per gap bucket and per
 * provider. Only pairs of the same model are comparable, which is exactly the
 * set the cache rule already uses.
 */
export declare function gapReportOf(rows: readonly PairRow[]): GapReport;
/**
 * Empirical bounds on the provider cache TTL: the longest idle gap that still
 * reused the cache, and the shortest gap that lost it. Comparing the two per
 * provider turns TTL guesses into observations.
 */
export declare function ttlEvidenceOf(rows: readonly PairRow[]): TtlEvidenceRow[];
/**
 * Cache reuse losses with a best-effort reason: a compaction in between, an
 * idle gap long enough to be provider-side expiry, or unknown.
 *
 * Compactions come from the `compactions` table: one query for the sessions in
 * play, never one per loss.
 */
export declare function cacheDropsOf(
  db: Database,
  rows: readonly PairRow[],
  options?: {
    ttlHintMs?: number;
  },
): CacheDropRow[];
/** One row per provider, over every model it served. */
export declare function providerSummaryOf(rows: readonly StepRow[]): ProviderSummary[];
/** One row per model × provider: through which provider each model ran, and how much. */
export declare function providerBreakdownOf(rows: readonly StepRow[]): ProviderRow[];
/** ISO-8601 week number and its Monday, in local time. */
export declare function isoWeek(date: Date): {
  year: number;
  week: number;
  monday: Date;
};
/** Local end (exclusive) of the period that starts at `at`. */
export declare function periodEnd(at: number, granularity: PeriodGranularity): number;
/** Key, label and local start of the period `at` falls in. */
export declare function periodStart(
  at: number,
  granularity: PeriodGranularity,
): {
  key: string;
  label: string;
  start: number;
};
/**
 * Totals per local calendar day, week or month, oldest first.
 *
 * `otherRows` are the host's non-step usage records (compaction and title
 * generations). Their cost is added to the bucket they fall in, because the
 * session's own total includes it; the token buckets stay step-based.
 */
export declare function periodsOf(
  rows: readonly StepRow[],
  granularity: PeriodGranularity,
  otherRows?: readonly OtherUsageRow[],
): PeriodRow[];
