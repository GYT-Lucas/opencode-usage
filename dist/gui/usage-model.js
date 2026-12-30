import { parseCalendarDate } from "../lib/calendar-date.js";
import { cacheHit } from "../view/format.js";
import { breakdownModels, usageProviderName } from "../view/usage.js";
export const WINDOW_RANGES = ["today", "24h", "7d", "30d", "90d", "all", "between"];
/** How many series colors the window has; later providers share the last ("other") one. */
export const SERIES_COLORS = 6;
/**
 * The question for `choice`; undefined when it can't be asked: a session scope without a session,
 * or "between" without two dates in order. A session scope counts the whole session.
 */
export function usageQuery(choice) {
  if (choice.scope !== "all") {
    if (!choice.sessionID) return undefined;
    const query = { range: "session", sessionID: choice.sessionID };
    return choice.scope === "session" ? { ...query, subagents: false } : query;
  }
  if (choice.range !== "between") return { range: choice.range };
  const { from, to } = choice;
  if (!parseCalendarDate(from) || !parseCalendarDate(to) || to < from) return undefined;
  return { range: "between", from, to };
}
const TYPES = ["input", "cacheRead", "cacheWrite", "output"];
function share(part, whole) {
  return whole > 0 ? part / whole : 0;
}
function emptyByType() {
  return { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
}
function sumByType(rows) {
  const sum = emptyByType();
  for (const row of rows) for (const type of TYPES) sum[type] += row[type];
  return sum;
}
/** A model's key: unique in a report. */
export function modelKey(model) {
  return `${model.providerID}\n${model.modelID}`;
}
/** Each provider's series color, by its place in the report. */
export function providerColors(report) {
  return new Map(
    report.providers.map((row, index) => [row.providerID, Math.min(index, SERIES_COLORS - 1)]),
  );
}
/** The providers the views can filter by, in the report's order: [id, name]. */
export function usageProviders(report) {
  return report.providers.map((row) => [
    row.providerID,
    usageProviderName(row.providerID, report.providerNames),
  ]);
}
function modelsOf(report, providerID) {
  return report.models.filter((row) => providerID === undefined || row.providerID === providerID);
}
function dailyValues(report, models, mode) {
  const byDate = new Map();
  for (const model of models) {
    for (const day of model.days) {
      const value = mode === "cost" ? day.costUsd : day.tokens;
      byDate.set(day.date, (byDate.get(day.date) ?? 0) + value);
    }
  }
  return report.days.map((day) => byDate.get(day.date) ?? 0);
}
/** The chart of `models`, one series per provider, the biggest at the bottom. */
export function chartOf(report, models, mode) {
  const colors = providerColors(report);
  const series = report.providers
    .map((row) => row.providerID)
    .filter((id) => models.some((model) => model.providerID === id))
    .map((id) => ({
      providerID: id,
      name: usageProviderName(id, report.providerNames),
      color: colors.get(id) ?? SERIES_COLORS - 1,
      values: dailyValues(
        report,
        models.filter((model) => model.providerID === id),
        mode,
      ),
    }));
  return { dates: report.days.map((day) => day.date), series };
}
/** The view of `report` in `mode`; with `providerID`, of that provider only. */
export function usageView(report, mode, providerID) {
  const models = modelsOf(report, providerID);
  const colors = providerColors(report);
  const tokensByType = sumByType(models.map((model) => model.tokensByType));
  const costByType = sumByType(models.map((model) => model.costByType));
  const costUsd = models.reduce((sum, model) => sum + model.costUsd, 0);
  const processed = models.reduce((sum, model) => sum + model.tokens, 0);
  const unpriced = models.reduce((sum, model) => sum + model.unpricedTokens, 0);
  const total = mode === "cost" ? costUsd : processed;
  const picked = report.providers.filter(
    (row) => providerID === undefined || row.providerID === providerID,
  );
  // The report lists most cost first; in tokens, most tokens first.
  const rows = mode === "cost" ? picked : [...picked].sort((a, b) => b.tokens - a.tokens);
  return {
    mode,
    total,
    costUsd,
    sessions: providerID === undefined ? report.totals.sessions : (rows[0]?.sessions ?? 0),
    requests: providerID === undefined ? report.totals.requests : (rows[0]?.requests ?? 0),
    providers: rows.map((row) => ({
      providerID: row.providerID,
      name: usageProviderName(row.providerID, report.providerNames),
      color: colors.get(row.providerID) ?? SERIES_COLORS - 1,
      costUsd: row.costUsd,
      tokens: row.tokens,
      share: share(mode === "cost" ? row.costUsd : row.tokens, total),
      sessions: row.sessions,
      unpricedTokens: row.unpricedTokens,
    })),
    tokens: {
      processed,
      cachedInput: tokensByType.cacheRead,
      uncachedInput: tokensByType.input + tokensByType.cacheWrite,
      output: tokensByType.output,
    },
    byType: mode === "cost" ? costByType : tokensByType,
    tokensByType,
    ...(providerID === undefined ? { cacheSavingsUsd: report.totals.cacheSavingsUsd } : {}),
    unpricedShare: share(unpriced, processed),
    chart: chartOf(report, models, mode),
  };
}
/** A model's name, with its provider when more than one provider serves that model id. */
function modelName(report, model) {
  const providers = report.models.filter((row) => row.modelID === model.modelID).length;
  return providers > 1 ? `${model.providerID}/${model.modelID}` : model.modelID;
}
/**
 * The breakdown's rows: models and providers most first in the mode, days newest first and
 * only those with tokens. Shares are of the view's total.
 */
export function breakdownRows(report, mode, by, providerID) {
  const view = usageView(report, mode, providerID);
  const valueOf = (row) => (mode === "cost" ? row.costUsd : row.tokens);
  if (by === "model") {
    const colors = providerColors(report);
    return breakdownModels(report, mode)
      .filter((model) => providerID === undefined || model.providerID === providerID)
      .map((model) => {
        const cache = cacheHit(model.tokensByType);
        return {
          key: modelKey(model),
          name: modelName(report, model),
          color: colors.get(model.providerID) ?? SERIES_COLORS - 1,
          value: valueOf(model),
          costUsd: model.costUsd,
          tokens: model.tokens,
          share: share(valueOf(model), view.total),
          priced: model.priced,
          ...(cache ? { cache } : {}),
        };
      });
  }
  if (by === "provider") {
    return view.providers.map((row) => ({
      key: row.providerID,
      name: row.name,
      color: row.color,
      value: valueOf(row),
      costUsd: row.costUsd,
      tokens: row.tokens,
      share: row.share,
      priced: !(row.tokens > 0 && row.unpricedTokens >= row.tokens),
    }));
  }
  const models = modelsOf(report, providerID);
  const costs = dailyValues(report, models, "cost");
  const tokens = dailyValues(report, models, "tokens");
  // A day is priced when a model used tokens with a price on it.
  const pricedDates = new Set(
    models.flatMap((model) =>
      model.days.filter((day) => day.priced && day.tokens > 0).map((day) => day.date),
    ),
  );
  return report.days
    .map((day, index) => {
      const row = { costUsd: costs[index] ?? 0, tokens: tokens[index] ?? 0 };
      return {
        key: day.date,
        name: day.date,
        value: valueOf(row),
        ...row,
        share: share(valueOf(row), view.total),
        priced: pricedDates.has(day.date),
      };
    })
    .filter((row) => row.tokens > 0)
    .reverse();
}
/** The model popup's numbers for the model with `key`; undefined when the report lacks it. */
export function modelDetail(report, mode, key, providerID) {
  const model = report.models.find((row) => modelKey(row) === key);
  if (!model) return undefined;
  const view = usageView(report, mode, providerID);
  const cache = cacheHit(model.tokensByType);
  return {
    model,
    name: modelName(report, model),
    providerName: usageProviderName(model.providerID, report.providerNames),
    color: providerColors(report).get(model.providerID) ?? SERIES_COLORS - 1,
    share: share(mode === "cost" ? model.costUsd : model.tokens, view.total),
    ...(model.priced && model.tokens > 0
      ? { perMillionUsd: (model.costUsd / model.tokens) * 1_000_000 }
      : {}),
    ...(cache ? { cache } : {}),
    chart: chartOf(report, [model], mode),
  };
}
/** The top of a chart's value axis: the smallest 1, 2 or 5 times a power of ten at or above `max`. */
export function niceMax(max) {
  if (!(max > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = max / power;
  const nice = step <= 1 ? 1 : step <= 2 ? 2 : step <= 5 ? 5 : 10;
  return nice * power;
}
/** The highest stacked total of any day. */
export function chartMax(chart) {
  return Math.max(
    0,
    ...chart.dates.map((_, index) =>
      chart.series.reduce((sum, series) => sum + (series.values[index] ?? 0), 0),
    ),
  );
}
/** The by-type parts as shares of their sum, in the order input, cache read, cache write, output. */
export function typeShares(byType) {
  const sum = TYPES.reduce((total, type) => total + byType[type], 0);
  return TYPES.map((type) => ({ type, value: byType[type], share: share(byType[type], sum) }));
}
//# sourceMappingURL=usage-model.js.map
