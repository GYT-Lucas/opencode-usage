import { type LineFields, type LineLabels, type TurnStats, type TurnTotalsView } from "./core.js";
import { QUOTA_VIEW, type QuotaFetch, type QuotaSeverity } from "./quota.js";
import type {
  CacheDropRow,
  CacheStats,
  CoverageReport,
  DbInfo,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  ModelUsage,
  Overview,
  PeriodGranularity,
  PeriodRow,
  ProviderRow,
  ProviderSummary,
  Range,
  SessionUsage,
  SwitchRow,
  TtlEvidenceRow,
  TurnUsage,
} from "./types.js";
/**
 * View models and formatting for the stats panel. Everything here is pure:
 * the panel component feeds query results in and renders the lines out, which
 * keeps the layout testable without a terminal. Lines may carry a `row`, the
 * identity the cursor selects and Enter drills into.
 */
export declare const PANEL_NAME = "usage-insights";
export declare const PANEL_VIEWS: readonly [
  "overview",
  "models",
  "tokens",
  "cache",
  "periods",
  "latency",
  "sessions",
  "turns",
  "db",
];
/**
 * The panel catalogue seen by the TUI and the Desktop. `go` is client-side
 * because the server part cannot reach the host's usage-limits endpoint; the
 * database-backed views stay in `PANEL_VIEWS`.
 */
export declare const CLIENT_VIEWS: readonly [
  "overview",
  "models",
  "tokens",
  "cache",
  "periods",
  "latency",
  "sessions",
  "turns",
  "db",
  "go",
];
export type PanelView = (typeof PANEL_VIEWS)[number] | typeof QUOTA_VIEW;
export declare const RANGE_KEYS: readonly ["session", "today", "7d", "30d", "all"];
export type RangeKey = (typeof RANGE_KEYS)[number];
export declare const GRANULARITIES: readonly ["day", "week", "month"];
export type Granularity = (typeof GRANULARITIES)[number];
export declare const DIMENSIONS: readonly ["model", "provider", "agent"];
export type DimensionKey = (typeof DIMENSIONS)[number];
export type PanelTone = "base" | "muted" | "warning" | "danger" | "accent" | "success";
/** One coloured run of a line. Used when values in one line need their own tone. */
export type PanelPart = {
  text: string;
  tone?: PanelTone;
};
/** What a selectable line stands for; Enter drills into it. */
export type PanelRow = {
  kind:
    | "model"
    | "session"
    | "conversation"
    | "period"
    | "provider"
    | "turn"
    | "prune"
    | "wipe"
    | "fixedContextRow"
    | "recommendation"
    | "backfill"
    | "vacuum"
    | "backfillHost";
  value: string;
  variant?: string | undefined;
};
export type PanelLine = {
  text: string;
  tone?: PanelTone;
  /** Coloured runs; when present, `text` is their concatenation. */
  parts?: readonly PanelPart[] | undefined;
  row?: PanelRow | undefined;
  /** TUI-only key hint; the desktop GUI filters these lines out. */
  hint?: boolean | undefined;
  /** Client-side section placeholder (live context, replaced by the client). */
  slot?: "fixedContext" | "contextGrowth" | undefined;
};
/** Sorting options per view; the first is the default. */
export declare const SORT_KEYS: Partial<Record<PanelView, readonly string[]>>;
export declare function sortKeys(view: PanelView): readonly string[];
export declare function defaultSort(view: PanelView): string;
/**
 * The Desktop view menu places Go immediately after Overview, because it is
 * live host state rather than a database report. The TUI keeps its numeric
 * key order (9 is db, 0 is go); only the Desktop dropdown uses this order.
 */
export declare function desktopViewOrder(views: readonly PanelView[]): readonly PanelView[];
export declare function nextSort(view: PanelView, current: string, step: number): string;
/** The views and ranges, as the command and the panel header understand them. */
export declare function parseArgs(
  input: string | undefined,
  views?: readonly PanelView[],
): {
  view?: PanelView;
  range?: RangeKey;
  dimension?: DimensionKey;
};
export declare function rangeFor(
  key: RangeKey,
  now: number,
  sessionStart?: number | undefined,
): Range | undefined;
export declare function rangeLabel(key: RangeKey): string;
export declare function nextIn<Value>(
  values: readonly Value[],
  current: Value,
  step: number,
): Value;
/** Which turns the `turns` view lists: the open session, or every session. */
export type TurnsScope = "session" | "all";
/**
 * Everything the panel remembers between openings. Stored through the host's
 * durable storage, so the panel reopens where the user left it.
 */
export type PanelSettings = {
  view: PanelView;
  range: RangeKey;
  sort: string;
  sortDesc: boolean;
  granularity: Granularity;
  turnsScope: TurnsScope;
  /** What the models view breaks down by. */
  dimension: DimensionKey;
  /** Empty string means "no filter". */
  modelID: string;
  /** The provider the model ran through. */
  providerID: string;
};
export declare const DEFAULT_SETTINGS: PanelSettings;
/** Merge persisted state with the defaults, dropping anything unrecognized. */
export declare function sanitizeSettings(
  raw: Partial<PanelSettings> | undefined,
  views?: readonly PanelView[],
): PanelSettings;
export declare function formatPercent(value: number | undefined, digits?: number): string;
export declare function formatCount(value: number): string;
export declare function formatMs(value: number | undefined): string;
export declare function formatTps(value: number | undefined): string;
/** A rate that has to fit a sidebar: whole numbers from 10 up. */
export declare function formatTpsCompact(value: number | undefined): string;
/**
 * A bare rate for a line that supplies its own `tps`/`rtps` label. Adding the
 * unit twice (`50/s tps`) is the easy mistake; this formatter exists so no
 * caller has to remember which one carries it.
 */
export declare function formatRateValue(value: number | undefined): string;
/** Idle gaps are read at a glance: seconds, minutes, hours, days. */
export declare function formatGap(value: number | undefined): string;
/** Cut a value to the width, dropping control characters first. */
export declare function truncate(value: string, width: number): string;
/**
 * Cut coloured runs to `width` cells while keeping each run's tone. The
 * ellipsis inherits the tone of the run it cuts, so the last visible colour
 * still describes the truncated value.
 */
export declare function truncateParts(parts: readonly PanelPart[], width: number): PanelPart[];
/** Keep both ends of a long id: the family reads first, the `#variant` last. */
export declare function truncateMiddle(value: string, width: number): string;
/**
 * A model cell keeps the variant visible: two rows of the same family must not
 * read alike after truncation.
 */
export declare function modelCell(
  modelID: string,
  variant: string | undefined,
  width: number,
): string;
export declare function padCell(value: string, width: number, align?: "left" | "right"): string;
export declare function formatTableRow(
  cells: readonly string[],
  widths: readonly number[],
  aligns?: readonly ("left" | "right")[],
): string;
/**
 * One column in a table that has to fit a panel width. `width` is the compact
 * width (and the fixed width when `max` is omitted); `max` is the widest it may
 * grow into leftover space; optional columns carry a priority and are added
 * only when they fit. `reserve` keeps the space an optional column would
 * otherwise take from the text column before it (a model name, a provider).
 */
export type TableColumnFit = {
  width: number;
  max?: number | undefined;
  priority?: number | undefined;
  reserve?: number | undefined;
};
export type FittedWidth = {
  index: number;
  width: number;
};
/**
 * Fit a table's columns into the panel width. Required columns are kept,
 * optional ones are added in priority order while they fit, and the leftover
 * goes to the columns in display order, each up to its maximum. Dropped
 * columns are absent from the result, so a caller never renders a zero-width
 * cell. The growth order is the display order: the text column is first.
 */
export declare function fitTableColumns(
  columns: readonly TableColumnFit[],
  width: number,
): FittedWidth[];
/** A fitted column ready to render: header, final width, alignment and cell. */
export type FittedTableColumn<Row> = {
  /** The column's position in the input, so callers can find a special one. */
  index: number;
  header: string;
  width: number;
  align: "left" | "right";
  cell: (row: Row) => string;
};
export declare function fitTable<Row>(
  columns: readonly (TableColumnFit & {
    header: string;
    align?: "left" | "right" | undefined;
    cell: (row: Row) => string;
  })[],
  width: number,
): FittedTableColumn<Row>[];
/** One table cell in the rich table: plain `text` plus optional coloured runs. */
export type RichCell = {
  text: string;
  parts?: readonly PanelPart[] | undefined;
};
/** A rich column: the cell receives its final width so it can size a bar. */
export type RichTableColumn<Row> = TableColumnFit & {
  header: string;
  align?: "left" | "right" | undefined;
  cell: (row: Row, width: number) => RichCell | string;
};
export type FittedRichColumn<Row> = RichTableColumn<Row> & {
  index: number;
  width: number;
  align: "left" | "right";
};
export declare function fitRichTable<Row>(
  columns: readonly RichTableColumn<Row>[],
  width: number,
): FittedRichColumn<Row>[];
/** Render one rich table cell at its column width and alignment. */
export declare function renderRichCell<Row>(column: FittedRichColumn<Row>, row: Row): PanelPart[];
/** One table row as rich runs: cells padded to their fitted widths. */
export declare function richTableRow<Row>(
  columns: readonly FittedRichColumn<Row>[],
  row: Row,
): PanelPart[];
/**
 * Build a table whose cells may carry coloured runs. It uses the same column
 * fitting rules as `fitTable`, and a row keeps its selectable `row` identity.
 */
export declare function richTable<Row>(
  rows: readonly Row[],
  columns: readonly RichTableColumn<Row>[],
  width: number,
  options?: {
    limit?: number | undefined;
    empty?: string | undefined;
    headerTone?: PanelTone | undefined;
    row?: ((row: Row) => PanelRow | undefined) | undefined;
    tone?: ((row: Row) => PanelTone | undefined) | undefined;
    more?: ((remaining: number) => string) | undefined;
  },
): PanelLine[];
export declare function count(n: number, singular: string, plural?: string): string;
/** Two label/value pairs per row, collapsed to one pair on narrow panels. */
export declare function kvGrid(
  pairs: readonly (readonly [string, string])[],
  width: number,
): PanelLine[];
/** Fold a series into at most `maxBars` summed buckets, so a sparkline stays a line. */
export declare function reduceSeries(values: readonly number[], maxBars?: number): number[];
/** Text sparkline: trends at a glance without a chart renderable. */
export declare function sparkline(values: readonly number[], maxBars?: number): string;
/**
 * The live line's buckets, so every aggregate the panel shows reconciles with
 * it: `in` is the uncached prompt (fresh input *and* cache writes), `prompt` is
 * what the provider saw, `out` is everything generated (visible *and*
 * reasoning). `write` and `reasoning` are the parts of `in` and `out`.
 */
export type UsageBuckets = {
  steps: number;
  input: number;
  prompt: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost: number;
  hit: number | undefined;
};
export declare function usageBuckets(usage: {
  steps: number;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost?: number | undefined;
}): UsageBuckets;
/**
 * The view tabs. The active one is bracketed so a single tone still reads
 * clearly; on a narrow panel the names shorten instead of wrapping, and the
 * active view always keeps its full name.
 */
export declare function viewBar(
  view: PanelView,
  width?: number,
  views?: readonly PanelView[],
): PanelLine;
export declare function keysFor(of: PanelView, range?: RangeKey): string;
export declare function filterSummary(filters: {
  modelID?: string | undefined;
  providerID?: string | undefined;
}): string | undefined;
export declare function granularityLabel(granularity: PeriodGranularity): string;
/** Help overlay: the keys and the exact meaning of every number. */
export declare function helpLines(width: number): PanelLine[];
/** The quota severity as a line tone; `normal` reads as the default tone. */
export declare function severityTone(severity: QuotaSeverity): PanelTone;
/** The full `go` view: the three meters, the monthly forecast and renewal. */
export declare function goQuotaLines(
  state: QuotaFetch | undefined,
  options: {
    now: number;
    width: number;
    name?: string | undefined;
    loading?: boolean | undefined;
    error?: string | undefined;
  },
): PanelLine[];
/** The compact block the TUI sidebar and Desktop Turns panel show before the session summary. */
export declare function goSidebarLines(
  state: QuotaFetch | undefined,
  now: number,
  width: number,
  name?: string,
): PanelLine[];
/** One activity bucket: prompt tokens by cache class and the steps inside it. */
export type ActivityPoint = {
  at: number;
  bucketMs: number;
  steps: number;
  fresh: number;
  cached: number;
  write: number;
};
export declare function overviewLines(
  data: {
    usage: Overview;
    session: Overview | undefined;
    /** Child sessions of the open session, when it has any. */
    subagents?: readonly SessionUsage[] | undefined;
    range: RangeKey;
    activity?: readonly ActivityPoint[] | undefined;
    coverage?: CoverageReport | undefined;
    /** `false` hides list-price estimates. */
    estimates?: boolean | undefined;
  },
  width: number,
): PanelLine[];
export type ModelExtras = {
  /** Reuse stats per `modelKey`, computed from the step facts. */
  cache?: Map<string, CacheStats> | undefined;
  /** Switches per `modelKey`, computed from the consecutive step pairs. */
  switches?: Map<string, SwitchRow> | undefined;
};
/**
 * Usage per model with the cache it actually got, the providers it ran through
 * and how often its identity changed. One line per model; `providers` keeps the
 * per-provider detail.
 */
export declare function shareBarCell(
  ratio: number | undefined,
  width: number,
  tone?: PanelTone,
): RichCell;
export declare function modelsLines(
  rows: readonly ModelUsage[],
  width: number,
  extras?: ModelExtras,
  limit?: number,
  estimates?: boolean,
): PanelLine[];
/** One row per provider, over every model it served. */
export declare function providerSummaryLines(
  rows: readonly ProviderSummary[],
  width: number,
  limit?: number,
  estimates?: boolean,
): PanelLine[];
/** One row per model × provider: the providers each model ran through. */
export declare function providerLines(
  rows: readonly ProviderRow[],
  width: number,
  limit?: number,
  estimates?: boolean,
): PanelLine[];
/** One model's reuse row, shared by the models and cache views. */
export type CacheModelRow = {
  usage: {
    modelID: string;
    variant: string | undefined;
  };
  cache: CacheStats;
};
export type CacheSeriesPoint = {
  at: number;
  hit: number | undefined;
  prompt: number;
  cached: number;
  fresh: number;
  write: number;
  loss: boolean;
};
export declare function richTableCell(parts: readonly PanelPart[]): RichCell;
export declare function hitBarCell(hit: number | undefined, width: number): RichCell;
/** Hit-rate column chart shared by the cache view and the period detail. */
export declare function cacheChartLines(
  series: readonly CacheSeriesPoint[],
  width: number,
  options?: {
    summaryHit?: number | undefined;
    title?: string | undefined;
  },
): PanelLine[];
export declare function cacheLines(
  data: {
    drops: readonly CacheDropRow[];
    evidence: readonly TtlEvidenceRow[];
    gap?: GapReport | undefined;
    models?: readonly CacheModelRow[] | undefined;
    summary?: CacheStats | undefined;
    series?: readonly CacheSeriesPoint[] | undefined;
  },
  width: number,
): PanelLine[];
export declare function periodLines(
  rows: readonly PeriodRow[],
  width: number,
  granularity: PeriodGranularity,
  limit?: number,
  estimates?: boolean,
  totalSessions?: number,
): PanelLine[];
export declare function latencyLines(
  report: LatencyReport,
  width: number,
  groups?: readonly LatencyGroupRow[] | undefined,
  limit?: number,
  estimates?: boolean,
): PanelLine[];
export declare function sessionsLines(
  rows: readonly SessionUsage[],
  width: number,
  options?: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    rollup?:
      | {
          subagentSteps: number;
          subagentCost: number;
          subagentListCost?: number | undefined;
        }
      | undefined;
  },
): PanelLine[];
/** The database view: where it lives, what it holds, and the two cleanups. */
export declare function dbLines(
  data: {
    info: DbInfo;
    busy?: boolean | undefined;
    now: number;
    estimates?: boolean | undefined;
  },
  width: number,
): PanelLine[];
export type LineFormatOptions = {
  labels?: Partial<LineLabels> | undefined;
  fields?: Partial<LineFields> | undefined;
  turnTotals?: TurnTotalsView | undefined;
  /** `false` hides list-price estimates everywhere this line is rendered. */
  estimates?: boolean | undefined;
};
/** The line's own view of a recorded turn, so both render identically. */
export declare function turnStats(turn: TurnUsage): TurnStats;
/**
 * A budget form of the turn line for a panel too narrow for the live line.
 * It always keeps the money and the identity, then adds the token volumes
 * while they fit. `turnsLines` uses the full line whenever it fits, so this
 * only changes the rows that would otherwise have their tail cut off.
 */
export declare function compactTurnLine(
  stats: TurnStats,
  width: number,
  options?: LineFormatOptions,
): string;
/**
 * Per-prompt history: one line per finished turn, rendered by the same
 * formatter as the live line (without the session segment, which would repeat
 * the same totals on every row). A narrow panel uses `compactTurnLine` rather
 * than cutting the money off the end of the line.
 */
/**
 * Chart block for the turns view and the Turns insights panel: one stacked
 * column per finished turn (cached/fresh/write) with the shared loss marker.
 */
export declare function turnsChartLines(rows: readonly TurnUsage[], width: number): PanelLine[];
/**
 * Full turns view: a compact aggregate summary, the per-turn chart and the
 * history cards. Used by Usage insights (TUI and Desktop) and `/usage-insights
 * turns`; the Turns insights panel builds its session summary and history with
 * the same helpers.
 */
export declare function turnsViewLines(
  rows: readonly TurnUsage[],
  width: number,
  options?: LineFormatOptions & {
    sessionTitles?: Map<string, string> | undefined;
  },
): PanelLine[];
/**
 * Per-prompt history: each turn is the live-line row (without the repeated
 * session segment) followed by its graphical rate/hit row. A narrow panel uses
 * `compactTurnLine` rather than cutting the money off the end.
 */
export declare function turnsLines(
  rows: readonly TurnUsage[],
  width: number,
  options?: LineFormatOptions & {
    sessionTitles?: Map<string, string> | undefined;
    intro?: boolean | undefined;
  },
): PanelLine[];
/**
 * The accumulated usage of one session for the Turns insights summary. It uses
 * the same composition bar and complete stats as the Overview, so the numbers
 * reconcile with the live line and the header badge.
 */
export declare function sessionSummaryLines(
  usage: Overview,
  budget?: number,
  estimates?: boolean,
  turns?: readonly TurnUsage[],
): PanelLine[];
/**
 * The Desktop Turns insights history: compact cards of three text rows plus a
 * composition bar and the shared warning line, keeping the provider/model,
 * steps, duration, Δ, tokens, rates, hit and cost of each turn.
 */
export declare function sidebarLines(
  rows: readonly TurnUsage[],
  options?: LineFormatOptions & {
    budget?: number | undefined;
  },
): PanelLine[];
