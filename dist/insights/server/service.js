import { basename } from "node:path";
import { contextCategoryOfSource } from "../shared/lib/fixed-context.js";
import { clampPanelWidth, clampTurnsLimit, MAX_HISTORY_WIDTH } from "../shared/lib/limits.js";
import {
  defaultSort,
  sessionSummaryLines,
  turnsChartLines,
  sidebarLines,
  sanitizeSettings,
} from "../shared/lib/panel-data.js";
import { rangeFor } from "../shared/lib/panel-data.js";
import { costOf } from "../shared/lib/pricing.js";
import { turnsInsightsView } from "../shared/lib/view-build.js";
import { cleanNativeView } from "../shared/lib/view-model.js";
import { buildPanel, buildPanelView } from "./panel-build.js";
import { openStatsDbWrite } from "./stats/db.js";
import { backfillFromHost, resolveHostDbPath } from "./stats/host-backfill.js";
import {
  fixedContextSamples,
  fixedContextSessionSample,
  sourceAttribution,
} from "./stats/insights.js";
import { backfillListCost, dbInfo, pruneOlderThan, vacuum, wipeAll } from "./stats/maintenance.js";
import { filterOptions, overview, sessionTotalsOf, turns } from "./stats/queries.js";
/**
 * The database-facing half of the plugin. It runs on the server (in-process as
 * a fallback, or inside `stats-worker`) and is the only code that reads or
 * writes the SQLite file for the panel, sidebar and maintenance actions. The
 * TUI and the desktop GUI only see the validated RPC surface.
 */
const DAY = 24 * 60 * 60 * 1000;
const MAX_DAYS = 3650;
export class ServiceError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
  }
}
function clamp(value, minimum, maximum) {
  if (!Number.isFinite(value)) return minimum;
  return Math.min(maximum, Math.max(minimum, Math.round(value)));
}
/** The `session` range starts when the session was created, not when a step ran. */
function sessionStart(db, sessionID) {
  const session = db
    .query("SELECT started_at AS at FROM sessions WHERE session_id = ?")
    .get(sessionID);
  if (session?.at !== null && session?.at !== undefined) return session.at;
  const step = db
    .query("SELECT MIN(COALESCE(created_at, recorded_at)) AS at FROM steps WHERE session_id = ?")
    .get(sessionID);
  return step?.at ?? undefined;
}
function redact(info, exposePaths) {
  if (exposePaths) return info;
  return { ...info, path: basename(info.path) };
}
function filtersOf(settings) {
  return {
    ...(settings.modelID !== "" ? { modelID: settings.modelID } : {}),
    ...(settings.providerID !== "" ? { provider: settings.providerID } : {}),
  };
}
function writeDb(path, run) {
  let db;
  try {
    db = openStatsDbWrite(path);
    return run(db);
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw new ServiceError("busy", "数据库正忙；请稍后再试");
  } finally {
    db?.close();
  }
}
export function createService(db, options) {
  const settingsOf = (input) => sanitizeSettings(input.settings);
  function infoOf() {
    return redact(dbInfo(db(), options.path), options.exposePaths);
  }
  function panel(input) {
    const settings = settingsOf(input);
    const database = settings.view === "db" ? infoOf() : undefined;
    const width = clampPanelWidth(input.width);
    const filters = filtersOf(settings);
    const now = Date.now();
    const sessionStartAt = sessionStart(db(), input.sessionID);
    const request = {
      db: db(),
      view: settings.view,
      range: settings.range,
      filters,
      granularity: settings.granularity,
      turnsScope: settings.turnsScope,
      sort: settings.sort === "" ? defaultSort(settings.view) : settings.sort,
      sortDesc: settings.sortDesc,
      sessionID: input.sessionID,
      sessionStart: sessionStartAt,
      now,
      format: { ...options.format, estimates: options.pricing },
      estimates: options.pricing,
      dimension: settings.dimension,
      ...(input.detail !== undefined ? { detail: input.detail } : {}),
      ...(database !== undefined ? { database } : {}),
      busy: input.busy === true,
      maintenance: options.maintenance,
      width,
    };
    const tokensRange = rangeFor(settings.range, now, sessionStartAt);
    const tokensSession =
      settings.range === "session" && input.sessionID !== "" ? input.sessionID : undefined;
    const tokensFilter = tokensSession === undefined ? undefined : { sessionID: tokensSession };
    const fixedContextSteps =
      settings.view === "tokens" ? overview(db(), tokensRange, tokensFilter).steps : undefined;
    const fixedContext =
      settings.view === "tokens"
        ? fixedContextSamples(
            db(),
            tokensRange,
            tokensSession,
            tokensSession === undefined ? input.sessionID : undefined,
          )
        : undefined;
    const fixedContextSession =
      settings.view === "tokens" && input.sessionID !== ""
        ? fixedContextSessionSample(db(), input.sessionID)
        : undefined;
    let contextGrowth;
    let contextGrowthTruncated;
    if (settings.view === "tokens") {
      const attribution = sourceAttribution(db(), tokensRange, tokensFilter);
      const grouped = new Map();
      for (const row of attribution.rows) {
        const category = contextCategoryOfSource(row.key);
        const current = grouped.get(category);
        if (current === undefined) {
          grouped.set(category, {
            category,
            count: row.count,
            entered: row.growth,
            reread: row.downstream,
          });
        } else {
          current.count += row.count;
          current.entered += row.growth;
          current.reread += row.downstream;
        }
      }
      contextGrowth = [...grouped.values()].sort((left, right) => right.reread - left.reread);
      contextGrowthTruncated = attribution.truncated;
    }
    const built = input.native === true ? buildPanelView(request) : undefined;
    return {
      lines: built?.lines ?? buildPanel(request),
      ...(built !== undefined ? { view: built.view } : {}),
      ...(database !== undefined ? { database } : {}),
      ...(fixedContext !== undefined ? { fixedContext } : {}),
      ...(fixedContextSteps !== undefined ? { fixedContextSteps } : {}),
      ...(fixedContextSession !== undefined ? { fixedContextSession } : {}),
      ...(contextGrowth !== undefined ? { contextGrowth } : {}),
      ...(contextGrowthTruncated !== undefined ? { contextGrowthTruncated } : {}),
    };
  }
  function turnHistory(input) {
    const handle = db();
    const width = clamp(input.width, 20, MAX_HISTORY_WIDTH);
    const limit = clampTurnsLimit(input.limit);
    const rows = turns(handle, { sessionID: input.sessionID, limit });
    const chart = turnsChartLines(rows, width);
    const usage = overview(handle, undefined, { sessionID: input.sessionID });
    const summary = [
      ...sessionSummaryLines(usage, width, options.pricing, rows),
      ...(chart[0]?.text === "" ? chart.slice(1) : chart),
    ];
    const history = sidebarLines(rows, {
      ...options.format,
      estimates: options.pricing,
      budget: width,
    });
    return {
      summary,
      history,
      ...(input.native === true
        ? {
            view: cleanNativeView(
              turnsInsightsView(usage, rows, { ...options.format, estimates: options.pricing }),
            ),
          }
        : {}),
    };
  }
  function sessionTotals(input) {
    return sessionTotalsOf(db(), input.sessionID);
  }
  function filters() {
    return filterOptions(db());
  }
  function requireMaintenance() {
    if (!options.maintenance) throw new ServiceError("disabled", "数据库维护已禁用");
  }
  function requireConfirm(confirm) {
    if (confirm !== true) throw new ServiceError("invalid", "需要先确认");
  }
  function prune(input) {
    requireMaintenance();
    requireConfirm(input.confirm);
    const days = clamp(input.days, 1, MAX_DAYS);
    return writeDb(options.path, (handle) => pruneOlderThan(handle, Date.now() - days * DAY));
  }
  function wipe(input) {
    requireMaintenance();
    requireConfirm(input.confirm);
    return writeDb(options.path, (handle) => wipeAll(handle));
  }
  function compact(input) {
    requireMaintenance();
    requireConfirm(input.confirm);
    return writeDb(options.path, (handle) => vacuum(handle, options.path));
  }
  function backfill(input, table) {
    if (!options.pricing) throw new ServiceError("disabled", "官方定价估算已关闭");
    requireMaintenance();
    requireConfirm(input.confirm);
    const prices = table ?? options.priceTable?.();
    if (prices === undefined) throw new ServiceError("unavailable", "模型目录不可用");
    return writeDb(options.path, (handle) =>
      backfillListCost(handle, (ref, tokens) => costOf(prices, ref, tokens)),
    );
  }
  function backfillHost(input) {
    requireMaintenance();
    requireConfirm(input.confirm);
    const hostPath = options.hostDbPath ?? resolveHostDbPath(options.env ?? process.env);
    if (hostPath === undefined) throw new ServiceError("unavailable", "找不到 OpenCode 数据库");
    let handle;
    try {
      handle = openStatsDbWrite(options.path);
      return backfillFromHost(handle, hostPath);
    } catch (error) {
      if (error instanceof ServiceError) throw error;
      throw new ServiceError("unavailable", error instanceof Error ? error.message : String(error));
    } finally {
      handle?.close();
    }
  }
  return {
    panel,
    turnHistory,
    sessionTotals,
    filters,
    dbInfo: infoOf,
    prune,
    wipe,
    compact,
    backfill,
    backfillHost,
  };
}
//# sourceMappingURL=service.js.map
