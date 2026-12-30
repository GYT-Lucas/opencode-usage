/**
 * What the usage window's Cost and Tokens views show, from a `UsageReport`: the question to ask
 * for the chosen range and sessions, the big total, the provider lines with their shares, the
 * daily chart split by provider, the request count and token totals, the "by type" bar, and the
 * breakdown by model, provider or day. Pure.
 *
 * With a provider picked, every number is that provider's: its requests, its models' tokens and
 * cost, with shares of its own total. The report's cache savings cover every provider, so they
 * show only without a pick. A provider's color is its place in the report's providers, so it
 * keeps its color whatever the pick.
 */
import type { UsageRange } from "../core/usage-ranges.js";
import type { UsageByType, UsageModelRow, UsageQuery, UsageReport } from "../core/usage.js";
import { type CacheHit } from "../view/format.js";
export type UsageMode = "cost" | "tokens";
/** Which sessions count: all of them, the session on screen, or it with its subagents. */
export type UsageScope = "all" | "session" | "tree";
export type UsageBreakdown = "model" | "provider" | "day";
/** The ranges the window offers, in order ("session" is a scope here). */
export type WindowRange = Exclude<UsageRange, "session">;
export declare const WINDOW_RANGES: readonly WindowRange[];
/** How many series colors the window has; later providers share the last ("other") one. */
export declare const SERIES_COLORS = 6;
export type UsageChoice = {
  range: WindowRange;
  scope: UsageScope;
  /** The session on screen, for the session scopes. */
  sessionID?: string;
  /** Local dates like "2026-10-01", for "between". */
  from: string;
  to: string;
};
/**
 * The question for `choice`; undefined when it can't be asked: a session scope without a session,
 * or "between" without two dates in order. A session scope counts the whole session.
 */
export declare function usageQuery(choice: UsageChoice): UsageQuery | undefined;
export type ProviderLine = {
  providerID: string;
  name: string;
  /** Its series color, 0 to `SERIES_COLORS` - 1. */
  color: number;
  costUsd: number;
  tokens: number;
  /** Its share of the view's total in the mode. */
  share: number;
  sessions: number;
  /** Its processed tokens of models without a price. */
  unpricedTokens: number;
};
export type TokenTotals = {
  processed: number;
  cachedInput: number;
  uncachedInput: number;
  output: number;
};
export type ChartSeries = {
  providerID: string;
  name: string;
  color: number;
  values: number[];
};
/** A stacked chart: one value per day for each series, first series at the bottom. */
export type ChartData = {
  dates: string[];
  series: ChartSeries[];
};
export type UsageView = {
  mode: UsageMode;
  /** The big number: cost or processed tokens. */
  total: number;
  costUsd: number;
  sessions: number;
  requests: number;
  providers: ProviderLine[];
  tokens: TokenTotals;
  byType: UsageByType;
  /** The same split of the token counts, shown next to the cost split. */
  tokensByType: UsageByType;
  /** Undefined with a provider picked (the report's savings cover every provider). */
  cacheSavingsUsd?: number;
  /** The share of processed tokens without a price. */
  unpricedShare: number;
  chart: ChartData;
};
export type BreakdownRow = {
  /** The model's key ("provider\nmodel") for a model row, which opens its details. */
  key: string;
  name: string;
  /** Its series color, for model and provider rows. */
  color?: number;
  /** Cost or tokens, as the mode counts. */
  value: number;
  costUsd: number;
  tokens: number;
  share: number;
  /** False when all its tokens come from models without a price. */
  priced: boolean;
  /** Model rows only. */
  cache?: CacheHit;
};
declare const TYPES: readonly ["input", "cacheRead", "cacheWrite", "output"];
/** A model's key: unique in a report. */
export declare function modelKey(model: Pick<UsageModelRow, "providerID" | "modelID">): string;
/** Each provider's series color, by its place in the report. */
export declare function providerColors(report: UsageReport): Map<string, number>;
/** The providers the views can filter by, in the report's order: [id, name]. */
export declare function usageProviders(report: UsageReport): Array<[string, string]>;
/** The chart of `models`, one series per provider, the biggest at the bottom. */
export declare function chartOf(
  report: UsageReport,
  models: UsageModelRow[],
  mode: UsageMode,
): ChartData;
/** The view of `report` in `mode`; with `providerID`, of that provider only. */
export declare function usageView(
  report: UsageReport,
  mode: UsageMode,
  providerID: string | undefined,
): UsageView;
/**
 * The breakdown's rows: models and providers most first in the mode, days newest first and
 * only those with tokens. Shares are of the view's total.
 */
export declare function breakdownRows(
  report: UsageReport,
  mode: UsageMode,
  by: UsageBreakdown,
  providerID: string | undefined,
): BreakdownRow[];
export type ModelDetail = {
  model: UsageModelRow;
  name: string;
  providerName: string;
  color: number;
  /** Its share of the view's total in the mode (the provider's, with one picked). */
  share: number;
  /** Cost per million processed tokens; undefined without a price or tokens. */
  perMillionUsd?: number;
  cache?: CacheHit;
  chart: ChartData;
};
/** The model popup's numbers for the model with `key`; undefined when the report lacks it. */
export declare function modelDetail(
  report: UsageReport,
  mode: UsageMode,
  key: string,
  providerID: string | undefined,
): ModelDetail | undefined;
/** The top of a chart's value axis: the smallest 1, 2 or 5 times a power of ten at or above `max`. */
export declare function niceMax(max: number): number;
/** The highest stacked total of any day. */
export declare function chartMax(chart: ChartData): number;
/** The by-type parts as shares of their sum, in the order input, cache read, cache write, output. */
export declare function typeShares(byType: UsageByType): Array<{
  type: (typeof TYPES)[number];
  value: number;
  share: number;
}>;
export {};
