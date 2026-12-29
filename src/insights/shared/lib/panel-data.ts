import {
  DEFAULT_FIELDS,
  DEFAULT_LABELS,
  displayTotals,
  formatClock,
  formatCost,
  formatDuration,
  formatLine,
  formatMoney,
  formatSpend,
  formatTokens,
  type LineFields,
  type LineLabels,
  type TurnStats,
  type TurnTotalsView,
} from "./core.js";
import {
  LOSS_MARK,
  barCell,
  chartAxis,
  chartColumns,
  hitTone,
  joinCells,
  legendItem,
  lossLegendItem,
  meterBar,
  packParts,
  padParts,
  part,
  rangeBarParts,
  richLine,
  stackedBar,
  stat,
  textOf,
  truncateRich,
  type ChartColumn,
} from "./graph.js";
import {
  DEFAULT_QUOTA_NAME,
  QUOTA_VIEW,
  formatCountdown,
  formatRenewal,
  formatRenewalCompact,
  forecastMonthly,
  meterSeverity,
  metersSeverity,
  quotaBar,
  quotaStatus,
  type GoMeter,
  type QuotaFetch,
  type QuotaSeverity,
} from "./quota.js";
import { sanitizeText } from "./text.js";
import type {
  CacheDropRow,
  CacheStats,
  CoverageReport,
  DbInfo,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  LatencyStats,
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
import { billedTokens, modelKey } from "./usage.js";

/**
 * View models and formatting for the stats panel. Everything here is pure:
 * the panel component feeds query results in and renders the lines out, which
 * keeps the layout testable without a terminal. Lines may carry a `row`, the
 * identity the cursor selects and Enter drills into.
 */

export const PANEL_NAME = "usage-insights";

export const PANEL_VIEWS = [
  "overview",
  "models",
  "tokens",
  "cache",
  "periods",
  "latency",
  "sessions",
  "turns",
  "db",
] as const;
/**
 * The panel catalogue seen by the TUI and the Desktop. `go` is client-side
 * because the server part cannot reach the host's usage-limits endpoint; the
 * database-backed views stay in `PANEL_VIEWS`.
 */
export const CLIENT_VIEWS = [...PANEL_VIEWS, QUOTA_VIEW] as const;
export type PanelView = (typeof PANEL_VIEWS)[number] | typeof QUOTA_VIEW;

export const RANGE_KEYS = ["session", "today", "7d", "30d", "all"] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];

export const GRANULARITIES = ["day", "week", "month"] as const;
export type Granularity = (typeof GRANULARITIES)[number];

export const DIMENSIONS = ["model", "provider", "agent"] as const;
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
export const SORT_KEYS: Partial<Record<PanelView, readonly string[]>> = {
  models: ["steps", "cached", "hit", "out", "cost", "share", "tps", "ttft"],
  latency: ["n", "tps", "ttft", "wall"],
  sessions: ["last", "steps", "cached", "cost"],
  turns: ["time", "cost", "tokens"],
};

export function sortKeys(view: PanelView): readonly string[] {
  return SORT_KEYS[view] ?? [];
}

export function defaultSort(view: PanelView): string {
  return sortKeys(view)[0] ?? "";
}

/**
 * The Desktop view menu places Go immediately after Overview, because it is
 * live host state rather than a database report. The TUI keeps its numeric
 * key order (9 is db, 0 is go); only the Desktop dropdown uses this order.
 */
export function desktopViewOrder(views: readonly PanelView[]): readonly PanelView[] {
  const go = views.indexOf(QUOTA_VIEW);
  if (go === -1) return views;
  const withoutGo = views.filter((view) => view !== QUOTA_VIEW);
  const overview = withoutGo.indexOf("overview");
  const at = overview === -1 ? 0 : overview + 1;
  return [...withoutGo.slice(0, at), QUOTA_VIEW, ...withoutGo.slice(at)];
}

export function nextSort(view: PanelView, current: string, step: number): string {
  const keys = sortKeys(view);
  if (keys.length === 0) return current;
  const index = keys.indexOf(current);
  if (index === -1) return keys[0]!;
  return keys[(index + step + keys.length) % keys.length]!;
}

/** The views and ranges, as the command and the panel header understand them. */
export function parseArgs(
  input: string | undefined,
  views: readonly PanelView[] = CLIENT_VIEWS,
): { view?: PanelView; range?: RangeKey; dimension?: DimensionKey } {
  const parsed: { view?: PanelView; range?: RangeKey; dimension?: DimensionKey } = {};
  for (const token of (input ?? "").split(/\s+/)) {
    const value = token.trim().toLowerCase();
    if (value === "") continue;
    if (value === "providers" && (views as readonly string[]).includes("models")) {
      parsed.view = "models";
      parsed.dimension = "provider";
    } else if ((views as readonly string[]).includes(value)) parsed.view = value as PanelView;
    else if ((RANGE_KEYS as readonly string[]).includes(value)) parsed.range = value as RangeKey;
  }
  return parsed;
}

export function rangeFor(
  key: RangeKey,
  now: number,
  sessionStart?: number | undefined,
): Range | undefined {
  switch (key) {
    case "session":
      return sessionStart === undefined ? undefined : { from: sessionStart };
    case "today": {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { from: start.getTime() };
    }
    case "7d":
      return { from: now - 7 * 24 * 60 * 60 * 1000 };
    case "30d":
      return { from: now - 30 * 24 * 60 * 60 * 1000 };
    case "all":
      return undefined;
  }
}

export function rangeLabel(key: RangeKey): string {
  switch (key) {
    case "session":
      return "本会话";
    case "today":
      return "今天";
    case "7d":
      return "7 天";
    case "30d":
      return "30 天";
    case "all":
      return "全部";
  }
}

export function nextIn<Value>(values: readonly Value[], current: Value, step: number): Value {
  const index = values.indexOf(current);
  if (index === -1) return values[0]!;
  return values[(index + step + values.length) % values.length]!;
}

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

export const DEFAULT_SETTINGS: PanelSettings = {
  view: "overview",
  range: "all",
  sort: "",
  sortDesc: true,
  granularity: "day",
  turnsScope: "session",
  dimension: "model",
  modelID: "",
  providerID: "",
};

/** Merge persisted state with the defaults, dropping anything unrecognized. */
export function sanitizeSettings(
  raw: Partial<PanelSettings> | undefined,
  views: readonly PanelView[] = CLIENT_VIEWS,
): PanelSettings {
  const settings = { ...DEFAULT_SETTINGS, ...raw };
  // The providers view used to be its own tab; persisted state from before
  // the merge lands on the models view with the provider dimension.
  const legacyProvider = (settings.view as string) === "providers";
  const viewValue = legacyProvider ? "models" : settings.view;
  const view = (views as readonly string[]).includes(viewValue)
    ? (viewValue as PanelView)
    : DEFAULT_SETTINGS.view;
  const explicitDimension = (raw as { dimension?: unknown } | undefined)?.dimension;
  return {
    view,
    range: (RANGE_KEYS as readonly string[]).includes(settings.range)
      ? settings.range
      : DEFAULT_SETTINGS.range,
    sort: typeof settings.sort === "string" ? settings.sort : DEFAULT_SETTINGS.sort,
    sortDesc: settings.sortDesc === true,
    granularity: (GRANULARITIES as readonly string[]).includes(settings.granularity)
      ? settings.granularity
      : DEFAULT_SETTINGS.granularity,
    turnsScope: settings.turnsScope === "all" ? "all" : "session",
    dimension:
      typeof explicitDimension === "string" &&
      (DIMENSIONS as readonly string[]).includes(explicitDimension)
        ? (explicitDimension as DimensionKey)
        : legacyProvider
          ? "provider"
          : DEFAULT_SETTINGS.dimension,
    modelID: typeof settings.modelID === "string" ? settings.modelID : "",
    providerID: typeof settings.providerID === "string" ? settings.providerID : "",
  };
}

// ---------------------------------------------------------------------------
// Primitive formatting
// ---------------------------------------------------------------------------

export function formatPercent(value: number | undefined, digits = 1): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatCount(value: number): string {
  return Number.isFinite(value) ? Math.round(value).toLocaleString("en-US") : "–";
}

export function formatMs(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const ms = Math.max(0, value);
  if (ms < 1_000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)}s`;
  return formatDuration(ms);
}

export function formatTps(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value < 0) return "–";
  return `${value.toFixed(1)}/s`;
}

/** A rate that has to fit a sidebar: whole numbers from 10 up. */
export function formatTpsCompact(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value < 0) return "–";
  return value >= 10 ? `${Math.round(value)}/s` : `${value.toFixed(1)}/s`;
}

/**
 * A bare rate for a line that supplies its own `tps`/`rtps` label. Adding the
 * unit twice (`50/s tps`) is the easy mistake; this formatter exists so no
 * caller has to remember which one carries it.
 */
export function formatRateValue(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value < 0) return "–";
  return value >= 10 ? String(Math.round(value)) : value.toFixed(1);
}

/** Idle gaps are read at a glance: seconds, minutes, hours, days. */
export function formatGap(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "–";
  const gap = Math.max(0, value);
  if (gap < 60_000) return `${Math.round(gap / 1_000)}s`;
  if (gap < 3_600_000) return `${Math.round(gap / 60_000)}m`;
  if (gap < 86_400_000) return `${(gap / 3_600_000).toFixed(1)}h`;
  return `${(gap / 86_400_000).toFixed(1)}d`;
}

/** Cut a value to the width, dropping control characters first. */
export function truncate(value: string, width: number): string {
  if (width <= 1) return "";
  const clean = sanitizeText(value);
  if (clean.length <= width) return clean;
  return `${clean.slice(0, width - 1).trimEnd()}…`;
}

/**
 * Cut coloured runs to `width` cells while keeping each run's tone. The
 * ellipsis inherits the tone of the run it cuts, so the last visible colour
 * still describes the truncated value.
 */
export function truncateParts(parts: readonly PanelPart[], width: number): PanelPart[] {
  if (width <= 0) return [];
  const clean = parts.map((part) => ({
    text: sanitizeText(part.text),
    ...(part.tone !== undefined ? { tone: part.tone } : {}),
  }));
  const total = clean.reduce((sum, part) => sum + part.text.length, 0);
  if (total <= width) return clean;
  if (width <= 1) return [];
  const budget = width - 1;
  const visible: PanelPart[] = [];
  let used = 0;
  for (const part of clean) {
    const room = budget - used;
    if (room <= 0) break;
    if (part.text.length <= room) {
      visible.push(part);
      used += part.text.length;
      continue;
    }
    const head = part.text.slice(0, room).trimEnd();
    if (head !== "") visible.push({ ...part, text: head });
    used = budget;
    break;
  }
  const last = visible[visible.length - 1];
  visible.push({ text: "…", ...(last?.tone !== undefined ? { tone: last.tone } : {}) });
  return visible;
}

/** Keep both ends of a long id: the family reads first, the `#variant` last. */
export function truncateMiddle(value: string, width: number): string {
  if (width <= 1) return "";
  const clean = sanitizeText(value);
  if (clean.length <= width) return clean;
  const head = Math.ceil((width - 1) / 2);
  const tail = width - 1 - head;
  return `${clean.slice(0, head)}…${clean.slice(clean.length - tail)}`;
}

/**
 * A model cell keeps the variant visible: two rows of the same family must not
 * read alike after truncation.
 */
export function modelCell(modelID: string, variant: string | undefined, width: number): string {
  return truncateMiddle(variant === undefined ? modelID : `${modelID} ${variant}`, width);
}

export function padCell(value: string, width: number, align: "left" | "right" = "left"): string {
  if (value.length >= width) return value;
  const padding = " ".repeat(width - value.length);
  return align === "right" ? `${padding}${value}` : `${value}${padding}`;
}

export function formatTableRow(
  cells: readonly string[],
  widths: readonly number[],
  aligns?: readonly ("left" | "right")[],
): string {
  const parts: string[] = [];
  for (let index = 0; index < cells.length; index += 1) {
    const width = widths[index] ?? 8;
    const align = aligns?.[index] ?? "left";
    parts.push(padCell(truncate(cells[index] ?? "", width), width, align));
  }
  return parts.join(" ");
}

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
export function fitTableColumns(columns: readonly TableColumnFit[], width: number): FittedWidth[] {
  const chosen = new Set<number>();
  for (let index = 0; index < columns.length; index += 1) {
    if (columns[index]!.priority === undefined) chosen.add(index);
  }
  if (chosen.size === 0) return [];
  const total = (): number => {
    let sum = chosen.size - 1;
    for (const index of chosen) sum += columns[index]!.width;
    return sum;
  };
  const optional = columns
    .map((column, index) => ({ column, index }))
    .filter((entry) => entry.column.priority !== undefined)
    .sort(
      (left, right) => left.column.priority! - right.column.priority! || left.index - right.index,
    );
  for (const { column, index } of optional) {
    if (total() + column.width + 1 + (column.reserve ?? 0) <= width) chosen.add(index);
  }
  // A panel narrower than the required set drops its trailing columns. Every
  // formatter orders the least important required column last for this case.
  while (chosen.size > 1 && total() > width) chosen.delete(Math.max(...chosen));
  const widths = new Map<number, number>();
  let room = width - total();
  for (let index = 0; index < columns.length && room > 0; index += 1) {
    if (!chosen.has(index)) continue;
    const column = columns[index]!;
    const grow = Math.min(room, (column.max ?? column.width) - column.width);
    if (grow <= 0) continue;
    widths.set(index, column.width + grow);
    room -= grow;
  }
  return [...chosen]
    .sort((left, right) => left - right)
    .map((index) => ({ index, width: widths.get(index) ?? columns[index]!.width }));
}

/** A fitted column ready to render: header, final width, alignment and cell. */
export type FittedTableColumn<Row> = {
  /** The column's position in the input, so callers can find a special one. */
  index: number;
  header: string;
  width: number;
  align: "left" | "right";
  cell: (row: Row) => string;
};

export function fitTable<Row>(
  columns: readonly (TableColumnFit & {
    header: string;
    align?: "left" | "right" | undefined;
    cell: (row: Row) => string;
  })[],
  width: number,
): FittedTableColumn<Row>[] {
  return fitTableColumns(columns, width).map(({ index, width: fitted }) => {
    const column = columns[index]!;
    return {
      index,
      header: column.header,
      width: fitted,
      align: column.align ?? "left",
      cell: column.cell,
    };
  });
}

/** One table cell in the rich table: plain `text` plus optional coloured runs. */
export type RichCell = { text: string; parts?: readonly PanelPart[] | undefined };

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

export function fitRichTable<Row>(
  columns: readonly RichTableColumn<Row>[],
  width: number,
): FittedRichColumn<Row>[] {
  return fitTableColumns(columns, width).map(({ index, width: fitted }) => {
    const column = columns[index]!;
    return { ...column, index, width: fitted, align: column.align ?? "left" };
  });
}

/** Render one rich table cell at its column width and alignment. */
export function renderRichCell<Row>(column: FittedRichColumn<Row>, row: Row): PanelPart[] {
  const cell = column.cell(row, column.width);
  const raw =
    typeof cell === "string"
      ? [part(cell, "base")]
      : cell.parts !== undefined && cell.parts.length > 0
        ? [...cell.parts]
        : [part(cell.text, "base")];
  return padParts(raw, column.width, column.align);
}

/** One table row as rich runs: cells padded to their fitted widths. */
export function richTableRow<Row>(
  columns: readonly FittedRichColumn<Row>[],
  row: Row,
): PanelPart[] {
  return joinCells(
    columns.map((column) => renderRichCell(column, row)),
    " ",
  );
}

/**
 * Build a table whose cells may carry coloured runs. It uses the same column
 * fitting rules as `fitTable`, and a row keeps its selectable `row` identity.
 */
export function richTable<Row>(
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
): PanelLine[] {
  const fitted = fitRichTable(columns, width);
  if (fitted.length === 0) return [{ text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  const lines: PanelLine[] = [
    {
      text: formatTableRow(
        fitted.map((column) => column.header),
        fitted.map((column) => column.width),
        fitted.map((column) => column.align),
      ),
      tone: options?.headerTone ?? HEADER_TONE,
    },
  ];
  if (rows.length === 0) {
    if (options?.empty !== undefined)
      lines.push({ text: truncate(options.empty, width), tone: "muted" });
    return lines;
  }
  const limit = options?.limit ?? rows.length;
  for (const row of rows.slice(0, limit)) {
    lines.push(
      richLine(richTableRow(fitted, row), {
        tone: options?.tone?.(row) ?? "base",
        ...(options?.row?.(row) !== undefined ? { row: options.row(row) } : {}),
      }),
    );
  }
  if (rows.length > limit && options?.more !== undefined) {
    lines.push({ text: truncate(options.more(rows.length - limit), width), tone: "muted" });
  }
  return lines;
}

export function count(n: number, singular: string, plural = singular): string {
  return `${formatCount(n)} ${n === 1 ? singular : plural}`;
}

/** Two label/value pairs per row, collapsed to one pair on narrow panels. */
export function kvGrid(pairs: readonly (readonly [string, string])[], width: number): PanelLine[] {
  const lines: PanelLine[] = [];
  const label = 11;
  const column = Math.floor(width / 2);
  // A pair that cannot fit on one line keeps its label and moves the value to
  // its own indented line. The coverage window is the long one: splitting it
  // preserves the whole range instead of cutting the end date.
  const pairLines = (pair: readonly [string, string]): string[] => {
    const text = `${padCell(pair[0], label)}${pair[1]}`;
    if (text.length <= width) return [text];
    return [padCell(pair[0], label), `  ${pair[1]}`].map((line) => truncate(line, width));
  };
  for (let index = 0; index < pairs.length; index += 2) {
    const left = pairs[index]!;
    const right = pairs[index + 1];
    if (right === undefined) {
      for (const text of pairLines(left)) lines.push({ text, tone: "base" });
      continue;
    }
    const leftText = `${padCell(left[0], label)}${left[1]}`;
    const rightText = `${padCell(right[0], label)}${right[1]}`;
    // Both columns have to fit the requested width: the value on the right may
    // be wider than half the panel (the coverage window dates are), and a line
    // that overflows wraps in the terminal instead of ending.
    const gap = Math.max(2, column - leftText.length);
    if (leftText.length + gap + rightText.length <= width) {
      lines.push({ text: `${leftText}${" ".repeat(gap)}${rightText}`, tone: "base" });
    } else {
      for (const text of pairLines(left)) lines.push({ text, tone: "base" });
      for (const text of pairLines(right)) lines.push({ text, tone: "base" });
    }
  }
  return lines;
}

const HEADER_TONE: PanelTone = "accent";
const SPARK = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"] as const;

/** Fold a series into at most `maxBars` summed buckets, so a sparkline stays a line. */
export function reduceSeries(values: readonly number[], maxBars = 48): number[] {
  if (values.length <= maxBars) return [...values];
  const group = Math.ceil(values.length / maxBars);
  const reduced: number[] = [];
  for (let index = 0; index < values.length; index += group) {
    reduced.push(values.slice(index, index + group).reduce((sum, value) => sum + value, 0));
  }
  return reduced;
}

/** Text sparkline: trends at a glance without a chart renderable. */
export function sparkline(values: readonly number[], maxBars = 48): string {
  if (values.length === 0) return "";
  const series = reduceSeries(values, maxBars);
  const max = Math.max(...series);
  if (max <= 0) return SPARK[0]!.repeat(series.length);
  return series
    .map(
      (value) =>
        SPARK[
          Math.min(SPARK.length - 1, Math.max(0, Math.round((value / max) * (SPARK.length - 1))))
        ]!,
    )
    .join("");
}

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

export function usageBuckets(usage: {
  steps: number;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost?: number | undefined;
}): UsageBuckets {
  const prompt = usage.input + usage.cached + usage.cacheWrite;
  return {
    steps: usage.steps,
    input: prompt - usage.cached,
    prompt,
    cached: usage.cached,
    cacheWrite: usage.cacheWrite,
    output: usage.output + usage.reasoning,
    reasoning: usage.reasoning,
    cost: usage.cost,
    listCost: usage.listCost ?? 0,
    hit: prompt > 0 ? usage.cached / prompt : undefined,
  };
}

// ---------------------------------------------------------------------------
// Chrome shared by every view
// ---------------------------------------------------------------------------

/**
 * The view tabs. The active one is bracketed so a single tone still reads
 * clearly; on a narrow panel the names shorten instead of wrapping, and the
 * active view always keeps its full name.
 */
export function viewBar(
  view: PanelView,
  width = 200,
  views: readonly PanelView[] = CLIENT_VIEWS,
): PanelLine {
  // Ten client views, ten digits: `0` is the tenth.
  const key = (index: number) => String((index + 1) % 10);
  const full = views.map((name, index) =>
    name === view ? `[${key(index)} ${name}]` : `${key(index)} ${name}`,
  );
  const candidates = [
    full,
    views.map((name, index) =>
      name === view ? `[${key(index)} ${name}]` : `${key(index)} ${name.slice(0, 3)}`,
    ),
  ];
  for (const parts of candidates) {
    const text = parts.join("  ");
    if (text.length <= width) return { text, tone: "muted" };
  }
  const index = views.indexOf(view);
  return {
    text: `[${index === -1 ? "?" : key(index)} ${view}] · 按 1-9 0 或 [ ] 切换`,
    tone: "muted",
  };
}

export function keysFor(of: PanelView, range?: RangeKey): string {
  if (of === QUOTA_VIEW) return "r 刷新 · t 时间范围 · 0 视图 · ? 帮助 · 配额来自 OpenCode Go";
  if (of === "db")
    return "↑↓ 选择操作 · 回车执行 · e 定价回填 · i 主机回填 · v 整理 · r 刷新 · 1-9 0 视图 · ? 帮助";
  if (of === "models")
    return "↑↓ 移动 · 回车进入 · d 模型/服务商/代理 · s 排序 · t 时间范围 · m/p 筛选 · x 清除 · 1-9 0 视图 · ? 帮助";
  if (of === "tokens") return "↑↓ 移动 · 回车打开详情 · t 时间范围 · r 刷新 · 1-9 0 视图 · ? 帮助";
  if (of === "periods")
    return "↑↓ 移动 · 回车进入 · b 分组 · t 时间范围 · m/p 筛选 · x 清除 · 1-9 0 视图 · ? 帮助";
  if (of === "turns") {
    return range === "session"
      ? "↑↓ 移动 · t 时间范围 · m/p 筛选 · x 清除 · 1-9 0 视图 · ? 帮助"
      : "↑↓ 移动 · a 范围 · t 时间范围 · m/p 筛选 · x 清除 · 1-9 0 视图 · ? 帮助";
  }
  return "↑↓ 移动 · 回车进入 · s 排序 · t 时间范围 · m/p 筛选 · x 清除 · 1-9 0 视图 · ? 帮助";
}

export function filterSummary(filters: {
  modelID?: string | undefined;
  providerID?: string | undefined;
}): string | undefined {
  const parts: string[] = [];
  if (filters.modelID !== undefined && filters.modelID !== "")
    parts.push(`模型=${filters.modelID}`);
  if (filters.providerID !== undefined && filters.providerID !== "")
    parts.push(`服务商=${filters.providerID}`);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function granularityLabel(granularity: PeriodGranularity): string {
  return granularity === "day" ? "每天" : granularity === "week" ? "每周" : "每月";
}

/** Help overlay: the keys and the exact meaning of every number. */
export function helpLines(width: number): PanelLine[] {
  const lines: PanelLine[] = [
    { text: "按键", tone: HEADER_TONE },
    { text: "  ↑ ↓ j k      移动光标 · 回车进入 · 退格返回" },
    { text: "  1-9 0 [ ]    选择视图 · 循环切换（1 总览 2 模型 3 Token 9 数据库 0 Go）" },
    { text: "  t shift+t    上一个 / 下一个时间范围" },
    { text: "  s shift+s    切换排序列 · 反转" },
    { text: "  d            模型视图：细分维度 模型 → 服务商 → 代理" },
    { text: "  b            周期分组：天 → 周 → 月" },
    { text: "  a            回合范围：本会话 ↔ 全部会话（按时间范围）" },
    { text: "  m p          按模型 / 服务商筛选（x 清除）" },
    { text: "  r            重新读取数据库 · f 全屏 · esc 关闭" },
    { text: "  e i v        数据库快捷键：官方定价回填 · 主机元数据回填 · 整理" },
    { text: "" },
    { text: "Token · 固定上下文与建议", tone: HEADER_TONE },
    { text: "  固定上下文      每次请求在会话开始前就携带的内容：" },
    { text: "                 代理提示、指令、工具、技能、OpenCode 指引" },
    { text: "  注入            步骤之间的上下文新增，按条目大小分摊" },
    { text: "  重读            同一链路中后续步骤重发的部分（≈）" },
    { text: "  期间内          每次请求 × 覆盖步数 · 固定项随每次请求发送" },
    { text: "  占比            各行与各条目占固定上下文总量的百分比" },
    { text: "  启动成本        各代理新会话第一步上下文的中位数" },
    { text: "  行详情          回车进入固定上下文或建议行可查看完整列表" },
    { text: "" },
    { text: "Go 配额 · 主机的 OpenCode Go 额度", tone: HEADER_TONE },
    { text: "  滚动窗口     5 小时窗口 · 每周 · 每月" },
    { text: "  预测         按本周期平均消耗速度推算的" },
    { text: "               重置时月度百分比（非采样历史）" },
    { text: "  重置         主机报告的月度重置时间" },
    { text: "  插件读取主机的本地 usage-limits 接口；" },
    { text: "  从不读取你的 API Key，也不与 Console 通信。" },
    { text: "数字 · 与实时遥测行相同的口径", tone: HEADER_TONE },
    { text: "  提示       服务商看到的全部内容：缓存 + 全新 + 写入" },
    { text: "  输入       未缓存部分：全新输入 + 缓存写入" },
    { text: "  缓存       从服务商提示词缓存读取的提示" },
    { text: "  写入       输入的一部分：写入该缓存的提示" },
    { text: "  命中       缓存 / 提示，按所选范围加权" },
    { text: "  命中 p50   每步命中率的中位数：可发现分裂模式" },
    { text: "  输出       生成的全部内容：可见输出 + 推理" },
    { text: "  推理       输出的一部分" },
    { text: "  成本       是钱不是 Token：回合累计每一步；$0 不显示" },
    { text: "  其他       压缩/标题用量：没有助手步骤的花费；" },
    { text: "            总览、周期与会话包含它；模型行不包含" },
    { text: "  ≈          主机报告为 $0 的步骤的官方定价估算；" },
    { text: "            `$0.12 + ≈ $3.40` 把实际计费与估算分开" },
    { text: "  耗时       请求 → 步骤完成 · 流式 请求 → 最后分块" },
    { text: "  ttft       请求 → 首个流式 Token" },
    { text: "  tps        输出+推理 / 首 Token → 最后分块（OpenCode 口径）" },
    { text: "  rtps       输出+推理 / 请求 → 最后分块（含 TTFT）" },
    { text: "  回合       200 tps · 2.1s ttft · 成本" },
    { text: "  会话       200 tps · 167 rtps · ttft p50 · 成本" },
    { text: "  切换       同一会话中某步的模型或服务商与上一步" },
    { text: "            不同的频率（模型视图的详情），以及" },
    { text: "            服务商切换损失的缓存" },
    { text: "" },
    { text: "身份", tone: HEADER_TONE },
    { text: "  服务商     模型经由的服务商，即 OpenCode 的配置" },
    { text: "            （opencode、opencode-go、deepseek 等）。网关可能" },
    { text: "            转发请求，但真正执行推理的上游不可观测，" },
    { text: "            因此服务商是各视图展示的身份。" },
    { text: "" },
    { text: "数据库", tone: HEADER_TONE },
    { text: "  数据库视图显示文件位置与内容；每个操作" },
    { text: "  都是一行：用 ↑↓ 选中，回车执行前会先确认" },
    { text: "  本地时间 · SQLite 位于 OpenCode 状态目录" },
  ];
  return lines.map((line) => ({ ...line, text: truncate(line.text, width) }));
}

// ---------------------------------------------------------------------------
// OpenCode Go quota
// ---------------------------------------------------------------------------

function quotaMeterLine(label: string, meter: GoMeter, now: number): PanelLine {
  const state =
    meter.limited || meter.percent >= 100 ? "已限流" : `已用 ${Math.round(meter.percent)}%`;
  const countdown = formatCountdown(meter.resetsAt, now);
  return {
    text: `  ${padCell(label, 9)}${quotaBar(meter.percent)}  ${state} · ${countdown === "已到期" ? "已到期待重置" : `${countdown} 后重置`}`,
    tone: severityTone(meterSeverity(meter)),
  };
}

/** The quota severity as a line tone; `normal` reads as the default tone. */
export function severityTone(severity: QuotaSeverity): PanelTone {
  switch (severity) {
    case "danger":
      return "danger";
    case "warning":
      return "warning";
    default:
      return "base";
  }
}

/** The full `go` view: the three meters, the monthly forecast and renewal. */
export function goQuotaLines(
  state: QuotaFetch | undefined,
  options: {
    now: number;
    width: number;
    name?: string | undefined;
    loading?: boolean | undefined;
    error?: string | undefined;
  },
): PanelLine[] {
  const { now, width, loading, error } = options;
  const name = options.name?.trim() || DEFAULT_QUOTA_NAME;
  const lines: PanelLine[] = [];
  const push = (text: string, tone: PanelTone = "base"): void => {
    lines.push({ text, tone });
  };

  if (state === undefined) {
    if (error !== undefined && error !== "") push(`Go 配额不可用：${error}`, "warning");
    else if (loading === true) push("正在读取 OpenCode Go 配额…", "muted");
    else push("OpenCode Go 配额不可用", "muted");
    return lines.map((line) => ({ ...line, text: truncate(line.text, width) }));
  }

  if (state.kind === "none") {
    push(name, "accent");
    push(
      state.reason === "console"
        ? "用 /connect 连接 OpenCode Console 后即可查看 Go 额度。"
        : "此工作区没有有效的 OpenCode Go 订阅。",
      "muted",
    );
    return lines.map((line) => ({ ...line, text: truncate(line.text, width) }));
  }

  const quota = state.quota;
  const workspace = quota.workspace?.name ?? quota.workspace?.id ?? "工作区";
  const status = quotaStatus(quota);
  const forecast = forecastMonthly(quota.monthly, now);

  push(`${name} · ${workspace}`, "accent");
  push(`状态      ${status}`, status === "正常" ? "base" : "danger");
  // The three meters keep their own line; the helper carries the tone.
  lines.push(quotaMeterLine("5 小时", quota.rolling, now));
  lines.push(quotaMeterLine("每周", quota.weekly, now));
  lines.push(quotaMeterLine("每月", quota.monthly, now));
  push("");

  if (forecast.reached || quota.monthly.limited) {
    push(`预测      月度限额已满 · ${formatRenewal(quota.monthly.resetsAt)} 重置`, "danger");
  } else if (now >= forecast.endAt) {
    push("预测      月度重置已到 · 请刷新", "warning");
  } else if (!forecast.available) {
    push("预测      周期刚开始，尚无法推算月度消耗速度", "muted");
  } else if (quota.monthly.percent === 0) {
    push("预测      本周期尚无月度用量", "muted");
  } else if (forecast.willExhaust && forecast.exhaustAt !== undefined) {
    const projected = Math.min(999, Math.round(forecast.projectedPercent));
    const headroom = Math.max(0, Math.round(100 - forecast.projectedPercent));
    push(
      `预测      重置时约 ${projected}% · 剩余 ${headroom}% · 约于 ${formatRenewal(
        forecast.exhaustAt,
      )} 达到限额 · ${forecast.ratePerDay.toFixed(1)}%/天`,
      "danger",
    );
  } else {
    const projected = Math.min(999, Math.round(forecast.projectedPercent));
    const headroom = Math.max(0, Math.round(100 - forecast.projectedPercent));
    push(
      `预测      重置时约 ${projected}% · 剩余 ${headroom}% · ${forecast.ratePerDay.toFixed(1)}%/天`,
      severityTone(forecast.severity),
    );
  }

  const renewal = formatRenewal(quota.monthly.resetsAt);
  const countdown = formatCountdown(quota.monthly.resetsAt, now);
  push(`重置      ${renewal} · ${countdown === "已到期" ? "已到期" : `${countdown} 后`}`, "muted");
  if (quota.workspace?.usageURL !== undefined)
    push(`控制台    ${quota.workspace.usageURL}`, "muted");
  const age = Math.max(0, now - quota.observedAt);
  push(`更新      ${age < 1_000 ? "刚刚" : `${formatDuration(age)} 前`}`, "muted");
  if (loading === true) push("刷新中…", "muted");
  if (error !== undefined && error !== "") push(`配额刷新失败：${error}`, "warning");

  return lines.map((line) => ({ ...line, text: truncate(line.text, width) }));
}

/** The compact block the TUI sidebar and Desktop Turns panel show before the session summary. */
export function goSidebarLines(
  state: QuotaFetch | undefined,
  now: number,
  width: number,
  name = DEFAULT_QUOTA_NAME,
): PanelLine[] {
  if (state?.kind !== "ok" || width <= 0) return [];
  const quota = state.quota;
  const forecast = forecastMonthly(quota.monthly, now);
  const meters = truncateParts(
    [
      {
        text: `5h ${Math.round(quota.rolling.percent)}%`,
        tone: severityTone(meterSeverity(quota.rolling)),
      },
      { text: " · ", tone: "muted" },
      {
        text: `周 ${Math.round(quota.weekly.percent)}%`,
        tone: severityTone(meterSeverity(quota.weekly)),
      },
      { text: " · ", tone: "muted" },
      {
        text: `月 ${Math.round(quota.monthly.percent)}%`,
        tone: severityTone(meterSeverity(quota.monthly)),
      },
    ],
    width,
  );
  let forecastText = "预测尚早";
  let forecastTone: PanelTone = "muted";
  if (forecast.reached || quota.monthly.limited) {
    forecastText = "月度限额已满";
    forecastTone = "danger";
  } else if (forecast.available && quota.monthly.percent > 0) {
    forecastText = `重置时约 ${Math.min(999, Math.round(forecast.projectedPercent))}% · ${forecast.ratePerDay.toFixed(1)}%/天`;
    forecastTone = forecast.severity === "normal" ? "muted" : forecast.severity;
  } else if (forecast.available && quota.monthly.percent === 0) {
    forecastText = "预测：暂无用量";
  }
  return [
    { text: truncate(name, width), tone: "accent" },
    {
      text: meters.map((part) => part.text).join(""),
      tone: severityTone(metersSeverity(quota)),
      parts: meters,
    },
    { text: truncate(forecastText, width), tone: forecastTone },
    {
      text: truncate(`重置 ${formatRenewalCompact(quota.monthly.resetsAt)}`, width),
      tone: "muted",
    },
  ];
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

/** One activity bucket: prompt tokens by cache class and the steps inside it. */
export type ActivityPoint = {
  at: number;
  bucketMs: number;
  steps: number;
  fresh: number;
  cached: number;
  write: number;
};

function spendText(cost: number, listCost: number, estimates: boolean): string {
  return (estimates ? formatMoney(cost, listCost) : undefined) ?? formatCost(cost);
}

function bucketLabel(at: number, bucketMs: number): string {
  const date = new Date(at);
  return bucketMs >= 86_400_000
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function scopeGroups(
  usage: Overview | SessionUsage,
  scope: "all" | "session",
  estimates: boolean,
): PanelPart[][][] {
  const buckets = usageBuckets(usage);
  const tokens: PanelPart[][] = [
    stat("提示", formatTokens(buckets.prompt)),
    stat("输入", formatTokens(buckets.input)),
    stat("输出", formatTokens(buckets.output)),
  ];
  if (buckets.reasoning > 0) tokens.push(stat("推理", formatTokens(buckets.reasoning)));

  const money: PanelPart[][] = [stat("成本", spendText(buckets.cost, buckets.listCost, estimates))];
  if ("tps" in usage && usage.tps !== undefined) money.push(stat("tps", formatTps(usage.tps)));
  if ("requestTps" in usage && usage.requestTps !== undefined)
    money.push(stat("rtps", formatTps(usage.requestTps)));
  if ("ttft" in usage && usage.ttft !== undefined)
    money.push(stat("ttft p50", formatMs(usage.ttft)));

  const counts: PanelPart[][] = [stat("步数", formatCount(buckets.steps))];
  if (scope === "all" && "sessions" in usage)
    counts.push(stat("会话", formatCount(usage.sessions)));
  if (scope === "all" && "prompts" in usage)
    counts.push(stat("提示数", formatCount(usage.prompts)));
  const other = usage.otherCost ?? 0;
  if (other > 0) counts.push(stat("其他", `${formatCost(other)} 压缩/标题`));

  const out = [tokens, money, counts];
  if (scope === "all" && "firstAt" in usage) {
    out.push([
      stat(
        "首次",
        usage.firstAt === undefined ? "–" : new Date(usage.firstAt).toLocaleString("en-GB"),
      ),
      stat(
        "最近",
        usage.lastAt === undefined ? "–" : new Date(usage.lastAt).toLocaleString("en-GB"),
      ),
    ]);
  }
  return out;
}

/** Lines of one scope: hit meter, composition bar, legend and the complete stats. */
function pushScope(
  lines: PanelLine[],
  usage: Overview | SessionUsage,
  scope: "all" | "session",
  width: number,
  estimates: boolean,
): void {
  const buckets = usageBuckets(usage);
  const fresh = Math.max(0, buckets.prompt - buckets.cached - buckets.cacheWrite);
  lines.push(
    richLine(
      truncateRich(
        [
          part(
            formatPercent(buckets.hit, 1),
            buckets.hit === undefined ? "muted" : hitTone(buckets.hit),
          ),
          part(" 缓存命中", "muted"),
        ],
        width,
      ),
      { tone: "base" },
    ),
  );
  lines.push(
    richLine(
      stackedBar(
        [
          { value: buckets.cached, tone: "success" },
          { value: fresh, tone: "accent" },
          { value: buckets.cacheWrite, tone: "muted" },
        ],
        Math.max(8, Math.min(48, width - 2)),
        { track: buckets.prompt <= 0 },
      ),
    ),
  );
  lines.push(
    ...packParts(
      [
        legendItem(`缓存 ${formatTokens(buckets.cached)}`, "success"),
        legendItem(`全新 ${formatTokens(fresh)}`, "accent"),
        legendItem(`写入 ${formatTokens(buckets.cacheWrite)}`, "muted"),
      ],
      width,
    ),
  );
  for (const group of scopeGroups(usage, scope, estimates)) {
    lines.push(...packParts(group, width));
  }
}

export function overviewLines(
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
): PanelLine[] {
  const lines: PanelLine[] = [];
  const estimates = data.estimates !== false;
  lines.push({ text: truncate(`总览 · ${rangeLabel(data.range)}`, width), tone: HEADER_TONE });
  pushScope(lines, data.usage, "all", width, estimates);

  if (data.activity !== undefined && data.activity.length > 1) {
    const points = data.activity;
    const columns: ChartColumn[] = points.map((point) => ({
      total: Math.max(0, point.fresh + point.cached + point.write),
      segments: [
        { value: point.cached, tone: "success" },
        { value: point.fresh, tone: "accent" },
        { value: point.write, tone: "muted" },
      ],
    }));
    const chart = chartColumns(columns, { width, height: 3 });
    lines.push({ text: "", tone: "muted" });
    lines.push({
      text: truncate(`活跃度 · ${count(points.length, "个分组")} · 提示 Token`, width),
      tone: HEADER_TONE,
    });
    if (chart.lines.length > 0) {
      lines.push(...chart.lines);
      const middle = Math.floor(points.length / 2);
      const labels = [
        { index: 0, text: bucketLabel(points[0]!.at, points[0]!.bucketMs) },
        ...(points.length > 2
          ? [{ index: middle, text: bucketLabel(points[middle]!.at, points[middle]!.bucketMs) }]
          : []),
        ...(points.length > 1
          ? [
              {
                index: points.length - 1,
                text: bucketLabel(
                  points[points.length - 1]!.at,
                  points[points.length - 1]!.bucketMs,
                ),
              },
            ]
          : []),
      ];
      lines.push(...chartAxis(chart.layout, labels, width));
      lines.push(
        ...packParts(
          [
            legendItem("缓存", "success"),
            legendItem("全新", "accent"),
            legendItem("写入", "muted"),
          ],
          width,
        ),
      );
    }
  }

  if (data.session !== undefined) {
    if (data.range !== "session") {
      lines.push({ text: "", tone: "muted" });
      lines.push({ text: truncate("本会话", width), tone: HEADER_TONE });
      pushScope(lines, data.session, "session", width, estimates);
    }
    if (data.subagents !== undefined && data.subagents.length > 0) {
      const steps = data.subagents.reduce((sum, row) => sum + row.steps, 0);
      const cost = data.subagents.reduce((sum, row) => sum + row.cost, 0);
      const listCost = data.subagents.reduce((sum, row) => sum + row.listCost, 0);
      lines.push({
        text: truncate(
          `子代理 ${count(data.subagents.length, "个会话")} · ${count(steps, "步")} · ${formatSpend(cost, estimates ? listCost : 0)}（仅子代理自身会话）`,
          width,
        ),
        tone: "muted",
      });
    }
  }

  if (data.coverage !== undefined) {
    const coverage = data.coverage;
    const share = (missing: number): string =>
      coverage.steps === 0 ? "–" : `${((missing / coverage.steps) * 100).toFixed(1)}%`;
    const coverageLine = (label: string, ratio: number, text: string): PanelLine => {
      const barWidth = Math.max(4, Math.min(12, width - 12 - text.length - 2));
      const parts: PanelPart[] = [part(padCell(label, 11), "muted")];
      if (barWidth >= 4) parts.push(...meterBar(ratio, barWidth, "accent"), part(" ", "muted"));
      parts.push(part(text, "base"));
      return richLine(truncateRich(parts, width));
    };
    lines.push({ text: "", tone: "muted" });
    lines.push({ text: truncate("数据覆盖", width), tone: HEADER_TONE });
    lines.push(
      coverageLine(
        "模型",
        coverage.steps > 0 ? 1 - coverage.missingModel / coverage.steps : 1,
        coverage.missingModel > 0
          ? `${count(coverage.models, "个模型")} · ${count(coverage.missingModel, "步")} 缺失 ${share(coverage.missingModel)}`
          : count(coverage.models, "个模型"),
      ),
    );
    lines.push(
      coverageLine(
        "服务商",
        coverage.steps > 0 ? 1 - coverage.missingProvider / coverage.steps : 1,
        coverage.missingProvider > 0
          ? `${count(coverage.providers, "个服务商")} · ${count(coverage.missingProvider, "步")} 缺失 ${share(coverage.missingProvider)}`
          : count(coverage.providers, "个服务商"),
      ),
    );
    lines.push(
      coverageLine(
        "TPS 计时",
        coverage.steps > 0 ? 1 - coverage.missingTps / coverage.steps : 1,
        coverage.missingTps > 0
          ? `${count(coverage.missingTps, "步")} 缺失 ${share(coverage.missingTps)}`
          : "0 步缺失",
      ),
    );
    {
      const eligible = Math.max(0, coverage.steps - coverage.missingTps);
      const eligibleShare =
        eligible === 0 ? "–" : `${((coverage.missingFirstToken / eligible) * 100).toFixed(1)}%`;
      lines.push(
        coverageLine(
          "TTFT",
          eligible > 0 ? Math.max(0, 1 - coverage.missingFirstToken / eligible) : 1,
          `${formatCount(coverage.missingFirstToken)}/${formatCount(eligible)} 步缺失${eligible > 0 ? ` ${eligibleShare}` : ""}`,
        ),
      );
    }
    lines.push(
      coverageLine(
        "完成",
        coverage.steps > 0 ? 1 - coverage.unsettled / coverage.steps : 1,
        coverage.unsettled > 0
          ? `${count(coverage.unsettled, "步")} 未完成 ${share(coverage.unsettled)}`
          : "0 步未完成",
      ),
    );
    lines.push(
      richLine(
        truncateRich(
          [
            part(padCell("窗口", 11), "muted"),
            part(
              `${coverage.firstAt === undefined ? "–" : new Date(coverage.firstAt).toLocaleString("en-GB")} → ${
                coverage.lastAt === undefined
                  ? "–"
                  : new Date(coverage.lastAt).toLocaleString("en-GB")
              }`,
              "base",
            ),
          ],
          width,
        ),
      ),
    );
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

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
export function shareBarCell(
  ratio: number | undefined,
  width: number,
  tone: PanelTone = "accent",
): RichCell {
  return richTableCell(barCell(ratio, formatPercent(ratio, 0), width, tone));
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function modelLabel(modelID: string, variant: string | undefined): string {
  return `${modelID}${variant === undefined ? "" : ` ${variant}`}`;
}

const MODEL_CHART_TONES: readonly PanelTone[] = ["success", "accent", "muted", "base"];

export function modelsLines(
  rows: readonly ModelUsage[],
  width: number,
  extras?: ModelExtras,
  limit = 40,
  estimates = true,
): PanelLine[] {
  const lines: PanelLine[] = [
    richLine(
      truncateRich(
        [
          part("模型", HEADER_TONE),
          part(` · ${count(rows.length, "个模型")} · 提示 Token 占比`, "muted"),
        ],
        width,
      ),
    ),
  ];
  if (rows.length === 0) {
    lines.push({ text: truncate("该时间范围内没有用量记录", width), tone: "muted" });
    return lines;
  }
  const prompts = new Map(rows.map((row) => [row, usageBuckets(row.totals).prompt]));
  const totalPrompt = rows.reduce((sum, row) => sum + (prompts.get(row) ?? 0), 0);
  const top = [...rows]
    .sort((left, right) => (prompts.get(right) ?? 0) - (prompts.get(left) ?? 0))
    .slice(0, 6);
  if (totalPrompt > 0) {
    lines.push(
      richLine(
        stackedBar(
          top.map((row, index) => ({
            value: prompts.get(row) ?? 0,
            tone: MODEL_CHART_TONES[index % MODEL_CHART_TONES.length]!,
          })),
          Math.max(8, Math.min(44, width - 2)),
          { track: true },
        ),
      ),
    );
    lines.push(
      ...packParts(
        top.map((row, index) =>
          legendItem(
            `${modelLabel(row.modelID, row.variant)} ${formatPercent((prompts.get(row) ?? 0) / totalPrompt, 0)}`,
            MODEL_CHART_TONES[index % MODEL_CHART_TONES.length]!,
          ),
        ),
        width,
      ),
    );
  }

  const columns = fitRichTable<ModelUsage>(
    [
      {
        header: "模型",
        width: 14,
        max: 36,
        cell: (row, column) => modelCell(row.modelID, row.variant, column),
      },
      {
        header: "步数",
        width: 6,
        align: "right",
        cell: (row) => formatCount(usageBuckets(row.totals).steps),
      },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        priority: 1,
        cell: (row) => formatTokens(prompts.get(row) ?? 0),
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => formatTokens(usageBuckets(row.totals).cached),
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 3,
        cell: (row, column) => {
          const cache = extras?.cache?.get(modelKey(row.modelID, row.variant));
          const hit = cache?.hit ?? usageBuckets(row.totals).hit;
          return hitBarCell(hit, column);
        },
      },
      {
        header: "输出",
        width: 7,
        max: 9,
        align: "right",
        priority: 4,
        cell: (row) => formatTokens(usageBuckets(row.totals).output),
      },
      {
        header: "成本",
        width: 8,
        max: 9,
        align: "right",
        cell: (row) => {
          const buckets = usageBuckets(row.totals);
          return formatSpend(buckets.cost, estimates ? buckets.listCost : 0);
        },
      },
      {
        header: "服务商",
        width: 21,
        max: 24,
        priority: 5,
        reserve: 22,
        cell: (row) => unique(row.providers.map((provider) => provider.providerID)).join(", "),
      },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 6,
        cell: (row, column) =>
          shareBarCell(totalPrompt > 0 ? (prompts.get(row) ?? 0) / totalPrompt : undefined, column),
      },
    ],
    width,
  );
  if (columns.length === 0) return [{ text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  const modelWidth = columns.find((column) => column.index === 0)?.width ?? 0;
  lines.push({
    text: formatTableRow(
      columns.map((column) => column.header),
      columns.map((column) => column.width),
      columns.map((column) => column.align),
    ),
    tone: HEADER_TONE,
  });

  for (const model of rows.slice(0, limit)) {
    const key = modelKey(model.modelID, model.variant);
    const cache = extras?.cache?.get(key);
    const switches = extras?.switches?.get(key);
    const details: string[] = [];
    if (cache !== undefined) details.push(`命中 p50 ${formatPercent(cache.hitP50)}`);
    if (switches !== undefined && switches.changes > 0) {
      // The dimensions overlap — a single switch can change both — so the
      // provider count is given as the part of the total that can cost a cache.
      const scope =
        switches.providerChanges > 0
          ? `（其中 ${formatCount(switches.providerChanges)} 次服务商切换）`
          : "";
      details.push(`${count(switches.changes, "次切换")}${scope}`);
      if (switches.cacheLost > 0) details.push(`切换时丢失 ${formatTokens(switches.cacheLost)}`);
    }
    lines.push(
      richLine(richTableRow(columns, model), {
        tone: "base",
        row: {
          kind: "model",
          value: model.modelID,
          ...(model.variant !== undefined ? { variant: model.variant } : {}),
        },
      }),
    );
    if (details.length > 0) {
      lines.push({
        text: truncate(
          `${" ".repeat(Math.min(modelWidth + 1, Math.max(0, width - 1)))}${details.join(" · ")}`,
          width,
        ),
        tone: "muted",
      });
    }
  }
  if (rows.length > limit)
    lines.push({
      text: truncate(
        `… 还有 ${count(rows.length - limit, "个模型")} · 缩小时间范围或添加筛选`,
        width,
      ),
      tone: "muted",
    });
  return lines;
}

// ---------------------------------------------------------------------------
// Providers (model × provider)
// ---------------------------------------------------------------------------

/** One row per provider, over every model it served. */
export function providerSummaryLines(
  rows: readonly ProviderSummary[],
  width: number,
  limit = 40,
  estimates = true,
): PanelLine[] {
  return richTable(
    rows,
    [
      {
        header: "服务商",
        width: 14,
        max: 32,
        cell: (row, column) => padText(row.provider ?? "–（未知）", column),
      },
      {
        header: "模型",
        width: 6,
        align: "right",
        priority: 4,
        cell: (row) => formatCount(row.models.length),
      },
      { header: "步数", width: 6, align: "right", cell: (row) => formatCount(row.usage.steps) },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 3,
        cell: (row, column) => shareBarCell(row.share, column),
      },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        cell: (row) => formatTokens(row.cache.prompt),
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        cell: (row) => formatTokens(row.cache.cached),
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 2,
        cell: (row, column) => hitBarCell(row.cache.hit, column),
      },
      {
        header: "tps p50",
        width: 8,
        align: "right",
        priority: 5,
        cell: (row) => formatTps(row.tps),
      },
      {
        header: "ttft p50",
        width: 8,
        max: 9,
        align: "right",
        priority: 6,
        cell: (row) => formatMs(row.ttft),
      },
      { header: "耗时", width: 7, align: "right", priority: 7, cell: (row) => formatMs(row.wall) },
      {
        header: "成本",
        width: 8,
        max: 9,
        align: "right",
        priority: 1,
        cell: (row) => formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0),
      },
    ],
    width,
    {
      limit,
      empty: "该时间范围内没有用量记录",
      // A step recorded without a provider is not a row to drill into.
      row: (row) =>
        row.provider === undefined ? undefined : { kind: "provider", value: row.provider },
      tone: (row) => (row.provider === undefined ? "muted" : "base"),
    },
  );
}

/** One row per model × provider: the providers each model ran through. */
export function providerLines(
  rows: readonly ProviderRow[],
  width: number,
  limit = 40,
  estimates = true,
): PanelLine[] {
  return richTable(
    rows,
    [
      {
        header: "模型",
        width: 24,
        max: 30,
        cell: (row, column) => modelCell(row.modelID, row.variant, column),
      },
      {
        header: "服务商",
        width: 12,
        max: 24,
        cell: (row, column) => padText(row.provider ?? "–（未知）", column),
      },
      { header: "步数", width: 6, align: "right", cell: (row) => formatCount(row.usage.steps) },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 5,
        cell: (row, column) => shareBarCell(row.share, column),
      },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => formatTokens(row.cache.prompt),
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        priority: 3,
        cell: (row) => formatTokens(row.cache.cached),
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 4,
        cell: (row, column) => hitBarCell(row.cache.hit, column),
      },
      {
        header: "tps p50",
        width: 8,
        align: "right",
        priority: 6,
        cell: (row) => formatTps(row.tps),
      },
      {
        header: "ttft p50",
        width: 8,
        max: 9,
        align: "right",
        priority: 7,
        cell: (row) => formatMs(row.ttft),
      },
      { header: "耗时", width: 7, align: "right", priority: 8, cell: (row) => formatMs(row.wall) },
      {
        header: "成本",
        width: 8,
        max: 9,
        align: "right",
        priority: 1,
        cell: (row) => formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0),
      },
    ],
    width,
    {
      limit,
      empty: "该时间范围内没有用量记录",
      row: (row) => ({
        kind: "model",
        value: row.modelID,
        ...(row.variant !== undefined ? { variant: row.variant } : {}),
      }),
      tone: (row) => (row.provider === undefined ? "muted" : "base"),
    },
  );
}

function padText(text: string, width: number): string {
  return text.length > width ? truncate(text, width) : text;
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

/** One model's reuse row, shared by the models and cache views. */
export type CacheModelRow = {
  usage: { modelID: string; variant: string | undefined };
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

export function richTableCell(parts: readonly PanelPart[]): RichCell {
  return { text: textOf(parts), parts };
}

export function hitBarCell(hit: number | undefined, width: number): RichCell {
  const label = formatPercent(hit);
  return richTableCell(barCell(hit, label, width, hitTone(hit)));
}

function keptBarCell(ratio: number | undefined, width: number): RichCell {
  const label = formatPercent(ratio, 0);
  const barWidth = Math.max(4, width - label.length - 1);
  const tone: PanelTone =
    ratio === undefined ? "muted" : ratio >= 0.99 ? "success" : ratio <= 0 ? "warning" : "accent";
  return richTableCell([...meterBar(ratio, barWidth, tone), part(` ${label}`, "base")]);
}

/** Hit-rate column chart shared by the cache view and the period detail. */
export function cacheChartLines(
  series: readonly CacheSeriesPoint[],
  width: number,
  options?: { summaryHit?: number | undefined; title?: string | undefined },
): PanelLine[] {
  if (series.length <= 1) return [];
  const lines: PanelLine[] = [];
  const lossIndexes = series
    .map((point, index) => (point.loss ? index : -1))
    .filter((index) => index >= 0);
  const columns: ChartColumn[] = series.map((point) => {
    const value = point.hit === undefined ? 0 : point.hit * 100;
    return { total: value, segments: [{ value, tone: hitTone(point.hit) }] };
  });
  const chart = chartColumns(columns, { width, height: 3, max: 100, losses: lossIndexes });
  if (chart.lines.length === 0) return lines;
  lines.push(
    richLine(
      truncateRich(
        [
          part(options?.title ?? "缓存命中率", HEADER_TONE),
          part(" · 每步", "muted"),
          ...(options?.summaryHit !== undefined
            ? [part(` · ${formatPercent(options.summaryHit, 1)}`, "muted")]
            : []),
          ...(lossIndexes.length > 0 ? [part(` · ${lossIndexes.length} 次未命中`, "warning")] : []),
        ],
        width,
      ),
    ),
  );
  lines.push(...chart.lines);
  const middle = Math.floor(series.length / 2);
  lines.push(
    ...chartAxis(
      chart.layout,
      [
        { index: 0, text: "#1" },
        ...(series.length > 2 ? [{ index: middle, text: `#${middle + 1}` }] : []),
        { index: series.length - 1, text: `#${series.length}` },
      ],
      width,
    ),
  );
  lines.push(
    ...packParts(
      [legendItem("命中率", "accent"), ...(lossIndexes.length > 0 ? [lossLegendItem()] : [])],
      width,
    ),
  );
  return lines;
}

/** Cache-drop reason as shown in the panel (storage keys stay untranslated). */
const REASON_LABELS: Record<string, string> = {
  expired: "缓存过期",
  compaction: "压缩",
  unknown: "未知",
};

export function cacheLines(
  data: {
    drops: readonly CacheDropRow[];
    evidence: readonly TtlEvidenceRow[];
    gap?: GapReport | undefined;
    models?: readonly CacheModelRow[] | undefined;
    summary?: CacheStats | undefined;
    series?: readonly CacheSeriesPoint[] | undefined;
  },
  width: number,
): PanelLine[] {
  const lines: PanelLine[] = [];
  const push = (text: string, tone: PanelTone = "base"): void => {
    lines.push({ text: truncate(text, width), tone });
  };
  lines.push({ text: truncate("缓存", width), tone: HEADER_TONE });

  if (data.summary !== undefined) {
    const summary = data.summary;
    const fresh = Math.max(0, summary.prompt - summary.cached - summary.cacheWrite);
    lines.push(
      richLine(
        truncateRich(
          [part(formatPercent(summary.hit, 1), hitTone(summary.hit)), part(" 缓存命中", "muted")],
          width,
        ),
      ),
    );
    lines.push(
      richLine(
        stackedBar(
          [
            { value: summary.cached, tone: "success" },
            { value: fresh, tone: "accent" },
            { value: summary.cacheWrite, tone: "muted" },
          ],
          Math.max(8, Math.min(48, width - 2)),
          { track: summary.prompt <= 0 },
        ),
      ),
    );
    lines.push(
      ...packParts(
        [
          legendItem(`缓存 ${formatTokens(summary.cached)}`, "success"),
          legendItem(`全新 ${formatTokens(fresh)}`, "accent"),
          legendItem(`写入 ${formatTokens(summary.cacheWrite)}`, "muted"),
        ],
        width,
      ),
    );
    const stats: PanelPart[][] = [
      stat("提示", formatTokens(summary.prompt)),
      stat("步数", formatCount(summary.steps)),
    ];
    if (summary.hitP50 !== undefined) stats.push(stat("命中 p50", formatPercent(summary.hitP50)));
    lines.push(...packParts(stats, width));
  }

  if (data.series !== undefined && data.series.length > 1) {
    const chart = cacheChartLines(data.series, width, { summaryHit: data.summary?.hit });
    if (chart.length > 0) lines.push({ text: "", tone: "muted" }, ...chart);
  }

  const total = data.drops.reduce((sum, drop) => sum + drop.tokens, 0);
  lines.push({ text: "", tone: "muted" });
  lines.push({ text: truncate("复用丢失", width), tone: HEADER_TONE });
  push(
    `${count(data.drops.length, "次事件")} · ${formatTokens(total)} Token`,
    total > 0 ? "warning" : "muted",
  );
  if (data.drops.length === 0) push("  无：整个空闲间隔内提示缓存都命中", "muted");
  for (const reason of ["expired", "compaction", "unknown"] as const) {
    const group = data.drops.filter((drop) => drop.reason === reason);
    if (group.length === 0) continue;
    const tokens = group.reduce((sum, drop) => sum + drop.tokens, 0);
    const share = total > 0 ? tokens / total : undefined;
    const reasonLabel = REASON_LABELS[reason] ?? reason;
    const prefix = `  ${padCell(reasonLabel, 11)}${formatCount(group.length)} · ${formatTokens(tokens)}`;
    const barWidth = width - prefix.length - 8;
    if (barWidth >= 4) {
      const tone: PanelTone =
        reason === "expired" ? "warning" : reason === "compaction" ? "accent" : "muted";
      lines.push(
        richLine(
          truncateRich(
            [
              part(`  ${padCell(reasonLabel, 11)}`, reason === "expired" ? "warning" : "muted"),
              part(
                `${formatCount(group.length)} · ${formatTokens(tokens)} `,
                reason === "expired" ? "warning" : "base",
              ),
              ...meterBar(share, barWidth, tone),
              part(` ${formatPercent(share, 1)}`, "muted"),
            ],
            width,
          ),
        ),
      );
    } else {
      push(`${prefix}  ${formatPercent(share, 1)}`, reason === "expired" ? "warning" : "muted");
    }
  }

  if (data.models !== undefined && data.models.length > 0) {
    lines.push({ text: "", tone: "muted" });
    push("按模型复用", HEADER_TONE);
    lines.push(
      ...richTable(
        data.models.slice(0, 10),
        [
          {
            header: "模型",
            width: 12,
            max: 30,
            cell: (row, column) => modelCell(row.usage.modelID, row.usage.variant, column),
          },
          {
            header: "步数",
            width: 6,
            align: "right",
            cell: (row) => formatCount(row.cache.steps),
          },
          {
            header: "提示",
            width: 7,
            max: 10,
            align: "right",
            cell: (row) => formatTokens(row.cache.prompt),
          },
          {
            header: "缓存",
            width: 7,
            max: 10,
            align: "right",
            cell: (row) => formatTokens(row.cache.cached),
          },
          {
            header: "写入",
            width: 6,
            max: 8,
            align: "right",
            priority: 1,
            cell: (row) => formatTokens(row.cache.cacheWrite),
          },
          {
            header: "命中",
            width: 12,
            max: 15,
            align: "right",
            priority: 2,
            cell: (row, column) => hitBarCell(row.cache.hit, column),
          },
          {
            header: "命中 p50",
            width: 7,
            max: 9,
            align: "right",
            priority: 3,
            cell: (row) => formatPercent(row.cache.hitP50),
          },
        ],
        width,
        {
          row: (row) => ({
            kind: "model",
            value: row.usage.modelID,
            ...(row.usage.variant !== undefined ? { variant: row.usage.variant } : {}),
          }),
        },
      ),
    );
  }

  if (data.gap !== undefined && data.gap.samples > 0) {
    lines.push({ text: "", tone: "muted" });
    push("缓存随空闲时间的存活", HEADER_TONE);
    const buckets = data.gap.buckets.filter((bucket) => bucket.samples > 0);
    lines.push(
      ...richTable(
        buckets,
        [
          { header: "间隔", width: 8, max: 12, cell: (bucket) => bucket.label },
          {
            header: "样本对",
            width: 6,
            align: "right",
            cell: (bucket) => formatCount(bucket.samples),
          },
          {
            header: "保留",
            width: 12,
            max: 15,
            align: "right",
            cell: (bucket, column) => keptBarCell(bucket.retainedRatio, column),
          },
          {
            header: "丢失",
            width: 7,
            align: "right",
            cell: (bucket) => formatCount(bucket.drops),
          },
          {
            header: "丢失量",
            width: 8,
            align: "right",
            cell: (bucket) => formatTokens(bucket.lostTokens),
          },
        ],
        width,
        { tone: (bucket) => (bucket.drops > 0 ? "warning" : "base") },
      ),
    );
    if (data.gap.providers.length > 1) {
      lines.push({ text: "", tone: "muted" });
      push("各服务商的复用保留", HEADER_TONE);
      lines.push(
        ...richTable(
          data.gap.providers.slice(0, 8),
          [
            { header: "服务商", width: 12, max: 30, cell: (row) => row.provider },
            { header: "样本对", width: 6, align: "right", cell: (row) => formatCount(row.samples) },
            {
              header: "保留",
              width: 12,
              max: 15,
              align: "right",
              cell: (row, column) => keptBarCell(row.retainedRatio, column),
            },
            {
              header: "丢失量",
              width: 8,
              align: "right",
              cell: (row) => formatTokens(row.lostTokens),
            },
          ],
          width,
        ),
      );
    }
  }

  lines.push({ text: "", tone: "muted" });
  push("观测到的缓存 TTL 边界", HEADER_TONE);
  if (data.evidence.length === 0) {
    push("  暂无可比较的步骤对", "muted");
  } else {
    const evidence = fitTable<TtlEvidenceRow>(
      [
        { header: "模型", width: 12, max: 44, cell: (row) => `${row.providerID}/${row.modelID}` },
        {
          header: "命中上限",
          width: 10,
          align: "right",
          cell: (row) => formatGap(row.maxHitGapMs),
        },
        {
          header: "丢失起点",
          width: 10,
          align: "right",
          cell: (row) => formatGap(row.minDropGapMs),
        },
        {
          header: "样本数",
          width: 7,
          align: "right",
          priority: 1,
          cell: (row) => formatCount(row.samples),
        },
      ],
      width,
    );
    if (evidence.length > 0) {
      lines.push({
        text: formatTableRow(
          evidence.map((column) => column.header),
          evidence.map((column) => column.width),
          evidence.map((column) => column.align),
        ),
        tone: "muted",
      });
      for (const row of data.evidence.slice(0, 10)) {
        lines.push({
          text: formatTableRow(
            evidence.map((column) => column.cell(row)),
            evidence.map((column) => column.width),
            evidence.map((column) => column.align),
          ),
          tone: "base",
        });
      }
    }
  }

  if (data.drops.length > 0) {
    lines.push({ text: "", tone: "muted" });
    push("最近丢失", HEADER_TONE);
    lines.push(
      ...richTable(
        [...data.drops].sort((left, right) => right.at - left.at).slice(0, 8),
        [
          {
            header: "时间",
            width: 8,
            cell: (drop) => new Date(drop.at).toLocaleTimeString("en-GB"),
          },
          {
            header: "服务商/模型",
            width: 14,
            max: 40,
            cell: (drop) => `${drop.providerID ?? ""}/${drop.modelID ?? ""}`,
          },
          {
            header: "Token",
            width: 7,
            align: "right",
            cell: (drop) => `−${formatTokens(drop.tokens)}`,
          },
          {
            header: "空闲",
            width: 8,
            max: 12,
            priority: 1,
            cell: (drop) => `${formatGap(drop.gapMs)}`,
          },
          {
            header: "原因",
            width: 14,
            max: 18,
            cell: (drop) => {
              const reasonTone: PanelTone = drop.reason === "expired" ? "warning" : "muted";
              const label = REASON_LABELS[drop.reason] ?? drop.reason;
              const parts = [part(`${LOSS_MARK} `, "warning"), part(label, reasonTone)];
              return { text: textOf(parts), parts };
            },
          },
        ],
        width,
        {
          tone: (drop) => (drop.reason === "expired" ? "warning" : "base"),
        },
      ),
    );
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export function periodLines(
  rows: readonly PeriodRow[],
  width: number,
  granularity: PeriodGranularity,
  limit = 40,
  estimates = true,
  totalSessions?: number,
): PanelLine[] {
  const lines: PanelLine[] = [];
  const totals = rows.reduce(
    (sum, row) => {
      sum.steps += row.usage.steps;
      sum.sessions += row.sessions;
      sum.input += row.usage.input;
      sum.cached += row.usage.cached;
      sum.cacheWrite += row.usage.cacheWrite;
      sum.output += row.usage.output;
      sum.reasoning += row.usage.reasoning;
      sum.cost += row.usage.cost;
      sum.listCost += row.usage.listCost;
      return sum;
    },
    {
      steps: 0,
      sessions: 0,
      input: 0,
      cached: 0,
      cacheWrite: 0,
      output: 0,
      reasoning: 0,
      cost: 0,
      listCost: 0,
    },
  );
  const overall = usageBuckets(totals);
  lines.push(
    richLine(
      truncateRich(
        [
          part("周期", HEADER_TONE),
          part(
            ` · ${granularityLabel(granularity)} · ${count(rows.length, "个周期")} · ${count(totals.steps, "步")} · 命中 ${formatPercent(overall.hit)}`,
            "muted",
          ),
        ],
        width,
      ),
    ),
  );

  const ordered = [...rows].sort((left, right) => left.at - right.at);
  if (ordered.length > 1) {
    const columns: ChartColumn[] = ordered.map((row) => {
      const buckets = usageBuckets(row.usage);
      const fresh = Math.max(0, buckets.input - buckets.cacheWrite);
      return {
        total: Math.max(0, buckets.prompt),
        segments: [
          { value: buckets.cached, tone: "success" as PanelTone },
          { value: fresh, tone: "accent" as PanelTone },
          { value: buckets.cacheWrite, tone: "muted" as PanelTone },
        ],
      };
    });
    const chart = chartColumns(columns, { width, height: 3 });
    lines.push(
      richLine(
        truncateRich(
          [part("每周期 Token", HEADER_TONE), part(" · 缓存 / 全新 / 写入", "muted")],
          width,
        ),
      ),
    );
    if (chart.lines.length > 0) {
      lines.push(...chart.lines);
      const middle = Math.floor(ordered.length / 2);
      lines.push(
        ...chartAxis(
          chart.layout,
          [
            { index: 0, text: ordered[0]!.label },
            ...(ordered.length > 2 ? [{ index: middle, text: ordered[middle]!.label }] : []),
            { index: ordered.length - 1, text: ordered[ordered.length - 1]!.label },
          ],
          width,
        ),
      );
      lines.push(
        ...packParts(
          [
            legendItem("缓存", "success"),
            legendItem("全新", "accent"),
            legendItem("写入", "muted"),
          ],
          width,
        ),
      );
    }
  }

  type PeriodDisplay = {
    key: string;
    label: string;
    steps: number;
    sessions: number;
    buckets: UsageBuckets;
    cost: string;
  };
  const share = (prompt: number): number | undefined =>
    overall.prompt > 0 ? prompt / overall.prompt : undefined;
  const columns = fitRichTable<PeriodDisplay>(
    [
      { header: "周期", width: 10, max: 24, cell: (row) => row.label },
      { header: "步数", width: 6, align: "right", cell: (row) => formatCount(row.steps) },
      {
        header: "会话",
        width: 6,
        align: "right",
        priority: 5,
        cell: (row) => formatCount(row.sessions),
      },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        priority: 1,
        cell: (row) => formatTokens(row.buckets.prompt),
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => formatTokens(row.buckets.cached),
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 3,
        cell: (row, column) => hitBarCell(row.buckets.hit, column),
      },
      {
        header: "输出",
        width: 7,
        max: 9,
        align: "right",
        priority: 4,
        cell: (row) => formatTokens(row.buckets.output),
      },
      { header: "成本", width: 8, max: 9, align: "right", cell: (row) => row.cost },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 6,
        cell: (row, column) => {
          const ratio = share(row.buckets.prompt);
          return richTableCell(barCell(ratio, formatPercent(ratio, 0), column, "accent"));
        },
      },
    ],
    width,
  );
  if (columns.length === 0)
    return [...lines, { text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  lines.push({
    text: formatTableRow(
      columns.map((column) => column.header),
      columns.map((column) => column.width),
      columns.map((column) => column.align),
    ),
    tone: HEADER_TONE,
  });
  const newest = [...rows].sort((left, right) => right.at - left.at).slice(0, limit);
  for (const row of newest) {
    const display: PeriodDisplay = {
      key: row.key,
      label: row.label,
      steps: row.steps,
      sessions: row.sessions,
      buckets: usageBuckets(row.usage),
      cost: formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0),
    };
    lines.push(
      richLine(richTableRow(columns, display), {
        tone: "base",
        row: { kind: "period", value: row.key },
      }),
    );
  }
  lines.push({ text: "", tone: "muted" });
  const total: PeriodDisplay = {
    key: "total",
    label: "合计",
    steps: totals.steps,
    sessions: totalSessions ?? totals.sessions,
    buckets: overall,
    cost: formatSpend(overall.cost, estimates ? overall.listCost : 0),
  };
  lines.push(richLine(richTableRow(columns, total), { tone: HEADER_TONE }));
  if (rows.length === 0)
    lines.push({ text: truncate("该时间范围内没有用量记录", width), tone: "muted" });
  return lines;
}

// ---------------------------------------------------------------------------
// Latency
// ---------------------------------------------------------------------------

export function latencyLines(
  report: LatencyReport,
  width: number,
  groups?: readonly LatencyGroupRow[] | undefined,
  limit = 12,
  estimates = true,
): PanelLine[] {
  const lines: PanelLine[] = [];
  lines.push({ text: truncate("延迟 · p50 / p90 / p99", width), tone: HEADER_TONE });

  const timeMax = Math.max(report.wall.p99 ?? 0, report.stream.p99 ?? 0, report.ttft.p99 ?? 0, 0);
  const rateMax = Math.max(report.tps.p99 ?? 0, report.requestTps.p99 ?? 0, 0);
  const metricLine = (
    label: string,
    stats: LatencyStats,
    format: (value: number | undefined) => string,
    max: number,
    tone: PanelTone,
    countValue?: number,
  ): PanelLine[] => {
    if (stats.p50 === undefined) {
      const missing = countValue === undefined ? "–" : `– · n ${formatCount(countValue)}`;
      return [richLine([part(padCell(label, 7), "base"), part(missing, "muted")])];
    }
    const values = `p50 ${format(stats.p50)} · p90 ${format(stats.p90)} · p99 ${format(stats.p99)}${
      countValue === undefined ? "" : ` · n ${formatCount(countValue)}`
    }`;
    const barWidth = Math.min(20, width - 7 - 2 - values.length - 2);
    if (barWidth >= 6) {
      return [
        richLine(
          truncateRich(
            [
              part(padCell(label, 7), "base"),
              ...rangeBarParts(stats.p50, stats.p90, stats.p99, max, barWidth, tone),
              part(` ${values}`, "muted"),
            ],
            width,
          ),
        ),
      ];
    }
    const plain = `${padCell(label, 7)}${values}`;
    if (plain.length <= width) return [{ text: plain, tone: "base" }];
    return packParts([stat(label, values)], width);
  };

  lines.push(...metricLine("耗时", report.wall, formatMs, timeMax, "accent", report.wall.count));
  lines.push(...metricLine("流式", report.stream, formatMs, timeMax, "accent"));
  lines.push(...metricLine("ttft", report.ttft, formatMs, timeMax, "accent"));
  lines.push(...metricLine("tps", report.tps, formatTps, rateMax, "success"));
  lines.push(...metricLine("rtps", report.requestTps, formatTps, rateMax, "success"));

  lines.push({ text: "", tone: "muted" });
  lines.push({
    text: truncate("耗时 = 请求到步骤完成 · 流式 = 请求到最后分块", width),
    tone: "muted",
  });
  lines.push({
    text: truncate(
      "ttft = 请求到首个 Token · tps = 首 Token 到最后分块 · rtps = 请求到最后分块",
      width,
    ),
    tone: "muted",
  });
  lines.push({
    text: truncate("条 = p50 → p90 · 尾 = p90 → p99", width),
    tone: "muted",
  });
  if (report.wall.count === 0)
    lines.push({ text: truncate("该时间范围内没有已完成的步骤", width), tone: "muted" });

  if (groups !== undefined && groups.length > 0) {
    lines.push({ text: "", tone: "muted" });
    lines.push({ text: truncate("按分组", width), tone: HEADER_TONE });
    const maxWall = Math.max(0, ...groups.map((row) => row.wall.p99 ?? 0));
    const shown = groups.slice(0, limit);
    const fitted = fitRichTable<LatencyGroupRow>(
      [
        { header: "分组", width: 8, max: 32, cell: (row) => row.label },
        { header: "n", width: 4, align: "right", cell: (row) => formatCount(row.count) },
        {
          header: "耗时带",
          width: 10,
          max: 12,
          priority: 2,
          cell: (row) => {
            const parts = rangeBarParts(
              row.wall.p50,
              row.wall.p90,
              row.wall.p99,
              maxWall,
              10,
              "accent",
            );
            return { text: textOf(parts), parts };
          },
        },
        { header: "耗时 p50", width: 8, align: "right", cell: (row) => formatMs(row.wall.p50) },
        {
          header: "耗时 p90",
          width: 8,
          max: 9,
          align: "right",
          priority: 1,
          cell: (row) => formatMs(row.wall.p90),
        },
        {
          header: "流式",
          width: 6,
          max: 9,
          align: "right",
          priority: 3,
          cell: (row) => formatMs(row.stream.p50),
        },
        {
          header: "tps p50",
          width: 8,
          max: 9,
          align: "right",
          cell: (row) => formatTps(row.tps.p50),
        },
        {
          header: "tps p90",
          width: 8,
          max: 9,
          align: "right",
          priority: 4,
          cell: (row) => formatTps(row.tps.p90),
        },
        {
          header: "ttft p50",
          width: 8,
          max: 9,
          align: "right",
          priority: 5,
          cell: (row) => formatMs(row.ttft.p50),
        },
        {
          header: "成本",
          width: 8,
          max: 9,
          align: "right",
          cell: (row) => formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0),
        },
      ],
      width,
    );
    if (fitted.length > 0) {
      lines.push({
        text: formatTableRow(
          fitted.map((column) => column.header),
          fitted.map((column) => column.width),
          fitted.map((column) => column.align),
        ),
        tone: "muted",
      });
      for (const row of shown) {
        const thin = row.count < 5;
        lines.push(
          richLine(richTableRow(fitted, row), {
            tone: thin ? "muted" : "base",
            row: { kind: "model", value: row.key },
          }),
        );
      }
    }
    lines.push({
      text: truncate("n < 5 时变暗：样本太少不宜比较", width),
      tone: "muted",
    });
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export function sessionsLines(
  rows: readonly SessionUsage[],
  width: number,
  options?: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    rollup?:
      | { subagentSteps: number; subagentCost: number; subagentListCost?: number | undefined }
      | undefined;
  },
): PanelLine[] {
  const limit = options?.limit ?? 20;
  const estimates = options?.estimates !== false;
  const totalTokens = rows.reduce((sum, row) => sum + billedTokens(row), 0);
  type SessionView = {
    title: string;
    steps: string;
    prompt: string;
    cached: string;
    hit: number | undefined;
    hitText: string;
    output: string;
    cost: string;
    share: number | undefined;
    shareText: string;
  };
  const viewOf = (row: SessionUsage, child: boolean): SessionView => {
    const buckets = usageBuckets(row);
    const tokens = billedTokens(row);
    const share = totalTokens > 0 ? tokens / totalTokens : undefined;
    return {
      title: `${child ? "↳ " : ""}${row.title ?? row.sessionID}`,
      steps: formatCount(buckets.steps),
      prompt: formatTokens(buckets.prompt),
      cached: formatTokens(buckets.cached),
      hit: buckets.hit,
      hitText: formatPercent(buckets.hit),
      output: formatTokens(buckets.output),
      cost: formatSpend(buckets.cost, estimates ? buckets.listCost : 0),
      share,
      shareText: formatPercent(share, 0),
    };
  };
  const columns = fitRichTable<SessionView>(
    [
      { header: "标题", width: 10, max: 48, cell: (row) => row.title },
      { header: "步数", width: 6, align: "right", cell: (row) => row.steps },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        priority: 1,
        cell: (row) => row.prompt,
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => row.cached,
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 3,
        cell: (row, column) => hitBarCell(row.hit, column),
      },
      { header: "输出", width: 7, max: 9, align: "right", priority: 4, cell: (row) => row.output },
      // The cost is the one column a narrow panel must keep: the list is a
      // spend report before it is a token report.
      { header: "成本", width: 8, max: 9, align: "right", cell: (row) => row.cost },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 5,
        cell: (row, column) => shareBarCell(row.share, column),
      },
    ],
    width,
  );
  const lines: PanelLine[] = [];
  if (columns.length === 0) return [{ text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  lines.push({
    text: formatTableRow(
      columns.map((column) => column.header),
      columns.map((column) => column.width),
      columns.map((column) => column.align),
    ),
    tone: HEADER_TONE,
  });
  const byID = new Map(rows.map((row) => [row.sessionID, row]));
  const ordered = rows.filter((row) => row.parentID === undefined || !byID.has(row.parentID));
  const children = rows.filter((row) => row.parentID !== undefined && byID.has(row.parentID));
  const orderedAll = [...ordered, ...children];

  for (const row of orderedAll.slice(0, limit)) {
    const child = row.parentID !== undefined && byID.has(row.parentID);
    const view = viewOf(row, child);
    lines.push(
      richLine(richTableRow(columns, view), {
        tone: child ? "muted" : "base",
        row: { kind: "session", value: row.sessionID },
      }),
    );
    const details = [
      row.directory ?? "",
      row.models.length > 1 ? count(row.models.length, "个模型") : "",
      (row.otherCost ?? 0) > 0 ? `其他 ${formatCost(row.otherCost!)}` : "",
    ]
      .filter((partText) => partText !== "")
      .join(" · ");
    lines.push({
      text: truncate(`${" ".repeat(child ? 2 : 0)}  ${details}`, width),
      tone: "muted",
    });
  }
  if (options?.rollup !== undefined && options.rollup.subagentSteps > 0) {
    const share = rows.reduce((sum, row) => sum + row.steps, 0);
    lines.push({ text: "", tone: "muted" });
    lines.push({
      text: truncate(
        `子代理 ${formatCount(options.rollup.subagentSteps)} 步（${formatPercent(share > 0 ? options.rollup.subagentSteps / share : undefined)}）· ${formatSpend(
          options.rollup.subagentCost,
          estimates ? (options.rollup.subagentListCost ?? 0) : 0,
        )}`,
        width,
      ),
      tone: "muted",
    });
  }
  if (rows.length > limit)
    lines.push({
      text: truncate(`… 还有 ${count(rows.length - limit, "个会话")} · 缩小时间范围`, width),
      tone: "muted",
    });
  if (rows.length === 0)
    lines.push({ text: truncate("该时间范围内没有会话记录", width), tone: "muted" });
  return lines;
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

/** The database view: where it lives, what it holds, and the two cleanups. */
export function dbLines(
  data: { info: DbInfo; busy?: boolean | undefined; now: number; estimates?: boolean | undefined },
  width: number,
): PanelLine[] {
  const lines: PanelLine[] = [];
  const size = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;
  lines.push({ text: truncate(data.info.path, width), tone: "base" });
  lines.push({
    text: truncate(
      `${size(data.info.bytes)}${data.info.walBytes === undefined ? "" : ` + ${size(data.info.walBytes)} wal`} · schema v${data.info.schemaVersion}`,
      width,
    ),
    tone: "muted",
  });
  lines.push({ text: "", tone: "muted" });
  lines.push({ text: "包含的表", tone: HEADER_TONE });
  const tableWidth = Math.max(12, ...data.info.tables.map((table) => table.name.length + 1));
  for (const table of data.info.tables) {
    lines.push({
      text: truncate(`  ${padCell(table.name, tableWidth)}${formatCount(table.rows)} 行`, width),
      tone: table.rows === 0 ? "muted" : "base",
    });
  }
  lines.push({
    text: truncate(
      `  覆盖范围    ${data.info.firstAt === undefined ? "–" : new Date(data.info.firstAt).toLocaleDateString("en-GB")} → ${
        data.info.lastAt === undefined
          ? "–"
          : new Date(data.info.lastAt).toLocaleDateString("en-GB")
      }`,
      width,
    ),
    tone: "muted",
  });

  lines.push({ text: "", tone: "muted" });
  lines.push({ text: "操作", tone: HEADER_TONE });
  // Every action is a selectable row in the TUI and a button with the same
  // meaning in the Desktop. Keys are shortcuts only; Enter/click always works.
  lines.push({
    text: truncate("  ↑↓ 选择操作 · 回车执行（先确认）· e/i/v 为快捷键", width),
    tone: "muted",
    hint: true,
  });
  const widths = [9, 11, 10];
  lines.push({
    text: formatTableRow(["清理", "删除", "早于"], widths, ["left", "right", "left"]),
    tone: "muted",
  });
  for (const option of data.info.removable) {
    const before = new Date(data.now - option.days * 24 * 60 * 60 * 1000).toLocaleDateString(
      "en-GB",
    );
    lines.push({
      text: formatTableRow(
        [`${option.days} 天`, `${formatCount(option.steps)} 步`, before],
        widths,
        ["left", "right", "left"],
      ),
      tone: option.steps === 0 ? "muted" : "base",
      row: { kind: "prune", value: String(option.days) },
    });
  }
  const priceDetail =
    data.estimates === false
      ? "官方定价估算已关闭"
      : data.info.schemaVersion < 10
        ? "记录器需先升级此数据库"
        : data.info.unpriced === 0
          ? "所有 $0 步骤都有价格"
          : `${formatCount(data.info.unpriced)} 个 $0 步骤缺少已知价格`;
  lines.push({
    text: truncate(`  回填官方定价估算 · ${priceDetail}`, width),
    tone: data.estimates !== false && data.info.unpriced > 0 ? "base" : "muted",
    row: { kind: "backfill", value: "prices" },
  });
  lines.push({
    text: truncate("  从 OpenCode 数据库回填 · 代理、提示与工具大小，不含内容", width),
    tone: "base",
    row: { kind: "backfillHost", value: "host" },
  });
  lines.push({
    text: truncate("  整理数据库 · 重写文件以回收已删除空间", width),
    tone: "base",
    row: { kind: "vacuum", value: "compact" },
  });
  const steps = data.info.tables.find((table) => table.name === "steps")?.rows ?? 0;
  const sessions = data.info.tables.find((table) => table.name === "sessions")?.rows ?? 0;
  lines.push({
    text: truncate(
      `  清空全部 · ${formatCount(steps)} 步 · ${formatCount(sessions)} 会话 · 不可撤销`,
      width,
    ),
    tone: steps === 0 && sessions === 0 ? "muted" : "warning",
    row: { kind: "wipe", value: "all" },
  });
  if (data.busy === true) {
    lines.push({ text: "", tone: "muted" });
    lines.push({
      text: truncate("记录器正在写入：请稍后再试整理", width),
      tone: "warning",
    });
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

export type LineFormatOptions = {
  labels?: Partial<LineLabels> | undefined;
  fields?: Partial<LineFields> | undefined;
  turnTotals?: TurnTotalsView | undefined;
  /** `false` hides list-price estimates everywhere this line is rendered. */
  estimates?: boolean | undefined;
};

/** The line's own view of a recorded turn, so both render identically. */
export function turnStats(turn: TurnUsage): TurnStats {
  return {
    endAt: turn.endAt,
    startAt: turn.promptAt ?? turn.endAt,
    promptAt: turn.promptAt,
    promptGapMs: turn.promptGapMs,
    providerID: turn.providerID,
    modelID: turn.modelID,
    variant: turn.variant,
    providerChanged: turn.providerChanged,
    modelChanged: turn.modelChanged,
    totals: turn.totals,
    latest: turn.latest,
    session: undefined,
    drops: turn.drops.map((drop) => ({
      messageID: drop.messageID,
      tokens: drop.tokens,
      prevCached: 0,
      gapMs: drop.gapMs,
    })),
    cacheDropTokens: turn.drops.reduce((sum, drop) => sum + drop.tokens, 0),
    cacheExpired: turn.drops.length > 0,
    steps: turn.steps,
  };
}

/**
 * A budget form of the turn line for a panel too narrow for the live line.
 * It always keeps the money and the identity, then adds the token volumes
 * while they fit. `turnsLines` uses the full line whenever it fits, so this
 * only changes the rows that would otherwise have their tail cut off.
 */
export function compactTurnLine(
  stats: TurnStats,
  width: number,
  options?: LineFormatOptions,
): string {
  const labels = { ...DEFAULT_LABELS, ...options?.labels };
  const fields = { ...DEFAULT_FIELDS, ...options?.fields };
  const estimates = options?.estimates !== false;
  const headParts: string[] = [];
  if (fields.clock && stats.endAt !== undefined) headParts.push(formatClock(stats.endAt));
  if (stats.providerID !== undefined) {
    let identity = stats.providerID;
    if (fields.model && stats.modelID !== undefined) identity += `/${stats.modelID}`;
    if (fields.variant && stats.variant) identity += ` ${stats.variant}`;
    headParts.push(identity);
  }
  let head = headParts.join(" ");
  const totals = options?.turnTotals === "sum" ? stats.totals : stats.latest;
  const display = displayTotals(totals);
  const money = fields.cost
    ? formatMoney(stats.totals.cost, estimates ? stats.totals.listCost : 0, labels.estimate)
    : undefined;
  const cost = money === undefined ? undefined : `${labels.cost} ${money}`.trim();
  const warning =
    fields.cacheExpiry && stats.cacheExpired
      ? `⚠ ${labels.cacheExpired} (−${formatTokens(stats.cacheDropTokens)}${stats.drops.length > 1 ? ` ×${stats.drops.length}` : ""})`
      : undefined;
  // Money and the cache warning are the facts that must survive; the tokens
  // are added only while the line still fits.
  let suffix = [warning, cost].filter((part): part is string => part !== undefined).join(" · ");
  if (suffix !== "" && suffix.length + 3 > width) suffix = cost ?? suffix;
  head = truncate(head, Math.max(0, width - (suffix === "" ? 0 : suffix.length + 3)));
  if (!fields.turn || stats.totals.steps === 0)
    return [head, suffix].filter((part) => part !== "").join(" · ");
  const input =
    display.prompt === display.input
      ? `${labels.input} ${formatTokens(display.input)}`
      : `${labels.input} ${formatTokens(display.input)} (${formatTokens(display.prompt)})`;
  const volumes = [
    input,
    `${labels.cached} ${formatTokens(display.cached)}`,
    `${labels.output} ${formatTokens(display.output)}`,
    ...(fields.reasoning ? [`${labels.reasoning} ${formatTokens(display.reasoning)}`] : []),
  ];
  let numbers = "";
  for (const volume of volumes) {
    const next = numbers === "" ? volume : `${numbers}, ${volume}`;
    if ([head, next, suffix].filter((part) => part !== "").join(" · ").length > width) break;
    numbers = next;
  }
  return [head, numbers, suffix].filter((part) => part !== "").join(" · ");
}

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
export function turnsChartLines(rows: readonly TurnUsage[], width: number): PanelLine[] {
  if (rows.length < 2) return [];
  const ordered = [...rows].sort(
    (left, right) => (left.endAt ?? left.promptAt ?? 0) - (right.endAt ?? right.promptAt ?? 0),
  );
  const losses = ordered
    .map((turn, index) => (turn.drops.length > 0 ? index : -1))
    .filter((index) => index >= 0);
  const columns: ChartColumn[] = ordered.map((turn) => {
    const display = displayTotals(turn.totals);
    const fresh = Math.max(0, display.prompt - display.cached - display.cacheWrite);
    return {
      total: Math.max(0, display.prompt),
      segments: [
        { value: display.cached, tone: "success" as PanelTone },
        { value: fresh, tone: "accent" as PanelTone },
        { value: display.cacheWrite, tone: "muted" as PanelTone },
      ],
    };
  });
  const chart = chartColumns(columns, { width, height: 3, losses });
  if (chart.lines.length === 0) return [];
  const lines: PanelLine[] = [
    { text: "", tone: "muted" },
    richLine(
      truncateRich(
        [
          part("每回合 Token", HEADER_TONE),
          part(` · ${count(rows.length, "个回合")}`, "muted"),
          ...(losses.length > 0 ? [part(` · ${losses.length} 次缓存丢失`, "warning")] : []),
        ],
        width,
      ),
    ),
    ...chart.lines,
  ];
  const middle = Math.floor(ordered.length / 2);
  lines.push(
    ...chartAxis(
      chart.layout,
      [
        { index: 0, text: "#1" },
        ...(ordered.length > 2 ? [{ index: middle, text: `#${middle + 1}` }] : []),
        { index: ordered.length - 1, text: `#${ordered.length}` },
      ],
      width,
    ),
  );
  lines.push(
    ...packParts(
      [
        legendItem("缓存", "success"),
        legendItem("全新", "accent"),
        legendItem("写入", "muted"),
        ...(losses.length > 0 ? [lossLegendItem()] : []),
      ],
      width,
    ),
  );
  return lines;
}

/**
 * Full turns view: a compact aggregate summary, the per-turn chart and the
 * history cards. Used by Usage insights (TUI and Desktop) and `/usage-insights
 * turns`; the Turns insights panel builds its session summary and history with
 * the same helpers.
 */
export function turnsViewLines(
  rows: readonly TurnUsage[],
  width: number,
  options?: LineFormatOptions & { sessionTitles?: Map<string, string> | undefined },
): PanelLine[] {
  const losses = rows.filter((turn) => turn.drops.length > 0).length;
  const lines: PanelLine[] = [];
  if (rows.length === 0) {
    lines.push({ text: truncate("该时间范围内没有已完成的回合", width), tone: "muted" });
    return lines;
  }
  lines.push(
    richLine(
      truncateRich(
        [
          part("回合", HEADER_TONE),
          part(` · ${count(rows.length, "个回合")} · 最新在前`, "muted"),
          ...(losses > 0 ? [part(` · ${losses} 次存在缓存丢失`, "warning")] : []),
        ],
        width,
      ),
    ),
  );
  const totals = rows.reduce(
    (sum, turn) => {
      sum.steps += turn.totals.steps;
      sum.input += turn.totals.input;
      sum.cached += turn.totals.cached;
      sum.cacheWrite += turn.totals.cacheWrite;
      sum.output += turn.totals.output;
      sum.reasoning += turn.totals.reasoning;
      sum.cost += turn.totals.cost;
      sum.listCost += turn.totals.listCost;
      return sum;
    },
    { steps: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0, cost: 0, listCost: 0 },
  );
  const aggregate: Overview = {
    ...totals,
    sessions: 0,
    prompts: 0,
    firstAt: undefined,
    lastAt: undefined,
    cacheHitRatio: undefined,
    tps: undefined,
    requestTps: undefined,
    ttft: undefined,
  };
  pushScope(lines, aggregate, "session", width, options?.estimates !== false);
  lines.push(...turnsChartLines(rows, width));
  lines.push({ text: "", tone: "muted" });
  lines.push(...turnsLines(rows.slice(0, 60), width, { ...options, intro: false }));
  return lines;
}

/**
 * Per-prompt history: each turn is the live-line row (without the repeated
 * session segment) followed by its graphical rate/hit row. A narrow panel uses
 * `compactTurnLine` rather than cutting the money off the end.
 */
export function turnsLines(
  rows: readonly TurnUsage[],
  width: number,
  options?: LineFormatOptions & {
    sessionTitles?: Map<string, string> | undefined;
    intro?: boolean | undefined;
  },
): PanelLine[] {
  const lines: PanelLine[] = [];
  const warning = rows.filter((turn) => turn.drops.length > 0).length;
  if (options?.intro !== false) {
    lines.push({
      text: truncate(
        `${count(rows.length, "个回合")} · 最新在前${warning > 0 ? ` · ${count(warning, "个回合")}存在缓存丢失` : ""}`,
        width,
      ),
      tone: "muted",
    });
  }
  const showSession = options?.sessionTitles !== undefined;
  for (const turn of rows) {
    const stats = turnStats(turn);
    const line = formatLine(stats, {
      ...options,
      fields: { ...options?.fields, session: false },
    });
    const title = showSession
      ? `${truncate(options!.sessionTitles!.get(turn.sessionID) ?? turn.sessionID, 18)}  `
      : "";
    const available = Math.max(0, width - title.length);
    const text = `${title}${line.length <= available ? line : compactTurnLine(stats, available, { ...options, fields: { ...options?.fields, session: false } })}`;
    lines.push({
      text: truncate(text, width),
      tone: turn.drops.length > 0 || turn.providerChanged ? "warning" : "base",
      row: { kind: "turn", value: turn.sessionID },
    });
    const display = displayTotals(options?.turnTotals === "sum" ? turn.totals : turn.latest);
    const hit = display.prompt > 0 ? display.cached / display.prompt : undefined;
    const barWidth = Math.min(10, Math.max(4, width - 22));
    const items: PanelPart[][] = [
      [
        part("命中 ", "muted"),
        ...meterBar(hit, barWidth, hitTone(hit)),
        part(` ${formatPercent(hit)}`, hitTone(hit)),
      ],
    ];
    if (turn.tps !== undefined) items.push([part(`${formatRateValue(turn.tps)} tps`, "muted")]);
    if (turn.requestTps !== undefined)
      items.push([part(`${formatRateValue(turn.requestTps)} rtps`, "muted")]);
    if (turn.ttft !== undefined) items.push([part(`${formatMs(turn.ttft)} ttft`, "muted")]);
    if (turn.drops.length > 0) items.push(lossLegendItem());
    lines.push(...packParts(items, Math.max(12, width - 2), { firstIndent: "  ", indent: "  " }));
  }
  if (rows.length === 0)
    lines.push({ text: truncate("该时间范围内没有已完成的回合", width), tone: "muted" });
  return lines;
}

/**
 * The accumulated usage of one session for the Turns insights summary. It uses
 * the same composition bar and complete stats as the Overview, so the numbers
 * reconcile with the live line and the header badge.
 */
export function sessionSummaryLines(
  usage: Overview,
  budget = 34,
  estimates = true,
  turns?: readonly TurnUsage[],
): PanelLine[] {
  const lines: PanelLine[] = [{ text: truncate("会话", budget), tone: HEADER_TONE }];
  pushScope(lines, usage, "session", budget, estimates);
  if (turns !== undefined && turns.length > 0) {
    const losses = turns.filter((turn) => turn.drops.length > 0).length;
    lines.push(
      ...packParts(
        [
          stat("显示回合数", formatCount(turns.length)),
          ...(losses > 0
            ? [
                lossLegendItem().map((item) => ({
                  ...item,
                  text: item.text.replace("缓存丢失", `${losses} 个显示回合存在缓存丢失`),
                })),
              ]
            : []),
        ],
        budget,
      ),
    );
  }
  lines.push({ text: "", tone: "muted" });
  return lines;
}

/**
 * The Desktop Turns insights history: compact cards of three text rows plus a
 * composition bar and the shared warning line, keeping the provider/model,
 * steps, duration, Δ, tokens, rates, hit and cost of each turn.
 */
export function sidebarLines(
  rows: readonly TurnUsage[],
  options?: LineFormatOptions & { budget?: number | undefined },
): PanelLine[] {
  const budget = options?.budget ?? 34;
  const labels = { ...DEFAULT_LABELS, ...options?.labels };
  const fields = { ...DEFAULT_FIELDS, ...options?.fields };
  const estimates = options?.estimates !== false;
  const lines: PanelLine[] = [];
  for (const turn of rows) {
    const display = displayTotals(options?.turnTotals === "sum" ? turn.totals : turn.latest);
    const clock = turn.endAt !== undefined ? formatClock(turn.endAt).slice(0, 5) : "--:--";
    const provider = turn.providerID ?? "未知";
    let identity = provider;
    if (fields.model && turn.modelID !== undefined) identity += `/${turn.modelID}`;
    if (fields.variant && turn.variant !== undefined && turn.variant !== "")
      identity += ` ${turn.variant}`;
    const changed = [
      turn.providerChanged ? labels.providerChanged : undefined,
      turn.modelChanged ? labels.modelChanged : undefined,
    ].filter((value): value is string => value !== undefined);

    const headerItems: PanelPart[][] = [];
    if (fields.clock) headerItems.push([part(clock, "muted")]);
    headerItems.push([part(identity, turn.providerChanged ? "warning" : "base")]);
    if (turn.steps > 0 && fields.turn) {
      headerItems.push([part(`${turn.steps} 步`, "muted")]);
    }
    if (turn.durationMs !== undefined) headerItems.push([part(formatMs(turn.durationMs), "muted")]);
    if (fields.cost) {
      const cost = estimates
        ? (formatMoney(turn.totals.cost, turn.totals.listCost, labels.estimate) ??
          formatCost(turn.totals.cost))
        : formatCost(turn.totals.cost);
      headerItems.push([part(cost, "base")]);
    }
    for (const label of changed) headerItems.push([part(label, "warning")]);
    lines.push(...packParts(headerItems, budget));

    const hit = display.prompt > 0 ? display.cached / display.prompt : undefined;
    const barWidth = Math.min(24, Math.max(3, budget - 12));
    if (barWidth >= 3) {
      lines.push(
        richLine(
          truncateRich(
            [
              part("  ", "muted"),
              ...meterBar(hit, barWidth, hitTone(hit)),
              part(` 命中 ${formatPercent(hit)}`, hitTone(hit)),
            ],
            budget,
          ),
        ),
      );
    }

    const inputPart: PanelPart[] = [
      part(`${labels.input} `, "muted"),
      part(formatTokens(display.input), "base"),
      ...(display.prompt !== display.input
        ? [part(` (${formatTokens(display.prompt)})`, "muted")]
        : []),
    ];
    const tokenItems: PanelPart[][] = [
      inputPart,
      stat(labels.cached, formatTokens(display.cached)),
      ...(display.cacheWrite > 0 ? [stat("写入", formatTokens(display.cacheWrite))] : []),
      stat(labels.output, formatTokens(display.output)),
      ...(fields.reasoning && display.reasoning > 0
        ? [stat(labels.reasoning, formatTokens(display.reasoning))]
        : []),
    ];
    lines.push(...packParts(tokenItems, budget, { firstIndent: "  ", indent: "  " }));

    const rateItems: PanelPart[][] = [];
    if (turn.tps !== undefined) rateItems.push([part(`${formatRateValue(turn.tps)} tps`, "muted")]);
    if (turn.requestTps !== undefined)
      rateItems.push([part(`${formatRateValue(turn.requestTps)} rtps`, "muted")]);
    if (turn.ttft !== undefined) rateItems.push([part(`${formatMs(turn.ttft)} ttft`, "muted")]);
    if (turn.promptGapMs !== undefined)
      rateItems.push([part(`Δ ${formatGap(turn.promptGapMs)}`, "muted")]);
    if (rateItems.length > 0)
      lines.push(...packParts(rateItems, budget, { firstIndent: "  ", indent: "  " }));

    if (fields.cacheExpiry && turn.drops.length > 0) {
      const dropped = turn.drops.reduce((sum, drop) => sum + drop.tokens, 0);
      const gap = turn.drops[0]?.gapMs;
      lines.push(
        richLine(
          truncateRich(
            [
              part("  ", "muted"),
              part(
                `⚠ ${labels.cacheExpired} (−${formatTokens(dropped)}${turn.drops.length > 1 ? ` ×${turn.drops.length}` : ""})`,
                "warning",
              ),
              ...(gap !== undefined ? [part(` · 空闲 ${formatGap(gap)}`, "muted")] : []),
            ],
            budget,
          ),
          { tone: "warning" },
        ),
      );
    }
    lines.push({ text: "", tone: "muted" });
  }
  if (rows.length === 0) lines.push({ text: "还没有已完成的回合", tone: "muted" });
  else if (lines[lines.length - 1]?.text === "") lines.pop();
  return lines;
}
