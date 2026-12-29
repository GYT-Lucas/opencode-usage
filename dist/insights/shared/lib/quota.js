import { formatDuration } from "./core.js";
/**
 * OpenCode Go allowance math and formatting.
 *
 * The host publishes one meter per window: `rolling` (5 hours), `weekly` and
 * `monthly`. Each meter carries the percentage used, whether Go refuses
 * requests until it resets, and the reset instant. The host does not publish
 * when the monthly cycle started, so the forecast infers it as one calendar
 * month before the reset. That assumption is shown in the UI instead of being
 * hidden in the number.
 */
export const QUOTA_VIEW = "go";
export const QUOTA_POLL_MS = 60_000;
/** The host does not expose the paid plan; this is the conservative default. */
export const DEFAULT_QUOTA_NAME = "OpenCode Go";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Below this much of a cycle the integer percentage is too coarse to project. */
const MIN_FORECAST_ELAPSED_MS = 30 * 60 * 1000;
/** The percentage at which a meter or the forecast starts to warn. */
export const QUOTA_WARNING_PERCENT = 90;
/**
 * The subscription label shown in the UI. The host's usage payload has no
 * `planType` (Go and Go Plus share the same meters), so an explicit
 * `quotaName` wins; otherwise use the provider's display name if the host
 * provides one, and finally the full default name.
 */
export function quotaNameOf(explicit, providerName) {
  const custom = explicit?.trim();
  if (custom !== undefined && custom !== "") return custom;
  const provider = providerName?.trim();
  if (provider !== undefined && provider !== "") return provider;
  return DEFAULT_QUOTA_NAME;
}
function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}
function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}
/**
 * The start of the cycle that ends at `endAt`, assuming the paid period has
 * the same day in the previous month. A shorter previous month uses its last
 * day, so 31 March maps to 28/29 February instead of overflowing into March.
 */
export function previousCycleStart(endAt) {
  if (!finite(endAt)) return endAt;
  const end = new Date(endAt);
  const year = end.getUTCFullYear();
  const month = end.getUTCMonth();
  const day = end.getUTCDate();
  const start = new Date(
    Date.UTC(
      year,
      month - 1,
      1,
      end.getUTCHours(),
      end.getUTCMinutes(),
      end.getUTCSeconds(),
      end.getUTCMilliseconds(),
    ),
  );
  const lastDay = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  start.setUTCDate(Math.min(day, lastDay));
  return start.getTime();
}
/**
 * Project the month's percentage to its reset from the cycle's average pace.
 * The projection is intentionally simple: with one observation per window it
 * is the only honest forecast the host data supports. It never invents a
 * sample history.
 */
export function forecastMonthly(meter, now) {
  const endAt = finite(meter.resetsAt) ? meter.resetsAt : now;
  const startAt = previousCycleStart(endAt);
  const total = Math.max(1, endAt - startAt);
  const elapsedMs = clamp(now - startAt, 0, total);
  const remainingMs = Math.max(0, endAt - now);
  const percent = clamp(finite(meter.percent) ? meter.percent : 0, 0, 100);
  const reached = meter.limited === true || percent >= 100;
  const ratePerDay =
    !reached && elapsedMs >= MIN_FORECAST_ELAPSED_MS && percent > 0
      ? percent / (elapsedMs / DAY_MS)
      : 0;
  const projectedPercent = reached
    ? 100
    : ratePerDay > 0
      ? percent + ratePerDay * (remainingMs / DAY_MS)
      : percent;
  const rawExhaustAt =
    !reached && ratePerDay > 0 && percent < 100
      ? now + ((100 - percent) / ratePerDay) * DAY_MS
      : undefined;
  const exhaustAt = rawExhaustAt !== undefined && rawExhaustAt < endAt ? rawExhaustAt : undefined;
  const willExhaust = exhaustAt !== undefined;
  const available =
    !reached && now < endAt && (elapsedMs >= MIN_FORECAST_ELAPSED_MS || percent === 0);
  // The band looks at the projected percentage, not today's: 90% at the reset
  // is a warning, 100% means the allowance runs out before the renewal.
  const severity =
    reached || projectedPercent >= 100
      ? "danger"
      : available && projectedPercent >= QUOTA_WARNING_PERCENT
        ? "warning"
        : "normal";
  return {
    startAt,
    endAt,
    elapsedMs,
    remainingMs,
    ratePerDay,
    projectedPercent,
    ...(exhaustAt !== undefined ? { exhaustAt } : {}),
    reached,
    available,
    willExhaust,
    severity,
  };
}
/** The more urgent of two severities. */
function worst(first, second) {
  if (first === "danger" || second === "danger") return "danger";
  if (first === "warning" || second === "warning") return "warning";
  return "normal";
}
/**
 * How urgent a current meter is: danger at the limit, warning from the same
 * 90% band the forecast uses. The text always carries the number too.
 */
export function meterSeverity(meter) {
  const percent = clamp(finite(meter.percent) ? meter.percent : 0, 0, 100);
  if (meter.limited === true || percent >= 100) return "danger";
  return percent >= QUOTA_WARNING_PERCENT ? "warning" : "normal";
}
/** The most urgent of the three live meters. */
export function metersSeverity(quota) {
  return worst(
    worst(meterSeverity(quota.rolling), meterSeverity(quota.weekly)),
    meterSeverity(quota.monthly),
  );
}
/**
 * The most urgent of the live meters and the monthly forecast. The header
 * badge uses it so the session spend follows the allowance state.
 */
export function quotaSeverity(quota, now) {
  return worst(metersSeverity(quota), forecastMonthly(quota.monthly, now).severity);
}
/** The values a bar chart needs, with the projection clamped to the track. */
export function quotaChart(meter, now) {
  const forecast = forecastMonthly(meter, now);
  const current = clamp(Math.round(finite(meter.percent) ? meter.percent : 0), 0, 100);
  const projected = forecast.reached ? 100 : Math.round(forecast.projectedPercent);
  return {
    current,
    forecast: clamp(projected, 0, 100),
    projectedPercent: projected,
    ratePerDay: forecast.ratePerDay,
    headroom: Math.max(0, 100 - projected),
    over: !forecast.reached && forecast.projectedPercent > 100,
    reached: forecast.reached,
    available: forecast.available,
    resetsAt: forecast.endAt,
    ...(forecast.exhaustAt !== undefined ? { exhaustAt: forecast.exhaustAt } : {}),
    severity: forecast.severity,
  };
}
/** A ten-cell ASCII bar that fits the TUI panel and the sidebar. */
export function quotaBar(percent, width = 10) {
  const value = clamp(finite(percent) ? percent : 0, 0, 100);
  const cells = Math.max(1, Math.round(width));
  const filled =
    value >= 100
      ? cells
      : value <= 0
        ? 0
        : Math.min(cells, Math.max(1, Math.round((value / 100) * cells)));
  return `[${"#".repeat(filled)}${"-".repeat(cells - filled)}]`;
}
const MONTH_NAMES = [
  "1月",
  "2月",
  "3月",
  "4月",
  "5月",
  "6月",
  "7月",
  "8月",
  "9月",
  "10月",
  "11月",
  "12月",
];
function pad2(value) {
  return value < 10 ? `0${value}` : String(value);
}
/**
 * Format a timestamp without relying on the global Intl object: the Desktop
 * Psychoscript runtime does not expose it, while the TUI and Desktop share
 * this module. `UTC` selects UTC for deterministic tests; otherwise local time.
 */
function renewalParts(at, timeZone) {
  if (!finite(at)) return undefined;
  const date = new Date(at);
  if (!finite(date.getTime())) return undefined;
  const utc = timeZone?.toUpperCase() === "UTC";
  const month = MONTH_NAMES[utc ? date.getUTCMonth() : date.getMonth()];
  if (month === undefined) return undefined;
  return {
    day: pad2(utc ? date.getUTCDate() : date.getDate()),
    month,
    year: String(utc ? date.getUTCFullYear() : date.getFullYear()),
    hour: pad2(utc ? date.getUTCHours() : date.getHours()),
    minute: pad2(utc ? date.getUTCMinutes() : date.getMinutes()),
  };
}
/** `15 Dec 2026 22:06` in the user's local time, or a fixed zone in tests. */
export function formatRenewal(at, timeZone) {
  const parts = renewalParts(at, timeZone);
  if (parts === undefined) return "–";
  return `${parts.day} ${parts.month} ${parts.year} ${parts.hour}:${parts.minute}`;
}
/** `15 Dec 22:06` for the narrow sidebar. */
export function formatRenewalCompact(at, timeZone) {
  const parts = renewalParts(at, timeZone);
  if (parts === undefined) return "–";
  return `${parts.day} ${parts.month} ${parts.hour}:${parts.minute}`;
}
/** `in 2d 4h`; a reset in the past reads `due`. */
export function formatCountdown(at, now) {
  const remaining = at - now;
  if (!finite(remaining)) return "–";
  if (remaining <= 0) return "已到期";
  return formatDuration(remaining);
}
/** The status line shared by the TUI and the chart. */
export function quotaStatus(quota) {
  const limited = [];
  if (quota.rolling.limited || quota.rolling.percent >= 100) limited.push("5 小时");
  if (quota.weekly.limited || quota.weekly.percent >= 100) limited.push("周");
  if (quota.monthly.limited || quota.monthly.percent >= 100) limited.push("月");
  return limited.length === 0 ? "正常" : `${limited.join(" / ")} 限额已满`;
}
function meterOf(value) {
  if (value === undefined || !finite(value.percent) || !finite(value.resetsAt)) return undefined;
  return {
    percent: Math.min(100, Math.max(0, Math.round(value.percent))),
    limited: value.limited === true,
    resetsAt: value.resetsAt,
  };
}
function workspaceOf(value) {
  const workspace = value?.workspace;
  if (
    workspace === undefined ||
    workspace === null ||
    typeof workspace.id !== "string" ||
    workspace.id === ""
  )
    return undefined;
  return {
    id: workspace.id,
    ...(typeof workspace.name === "string" && workspace.name !== ""
      ? { name: workspace.name }
      : {}),
    ...(typeof workspace.usageURL === "string" && workspace.usageURL !== ""
      ? { usageURL: workspace.usageURL }
      : {}),
  };
}
/** Validate and normalize the endpoint payload; exported for tests. */
export function normalizeQuota(data, now = Date.now()) {
  if (data === null || data === undefined) return { kind: "none", reason: "console" };
  const value = data;
  const go = value?.go;
  if (go === undefined || go === null) return { kind: "none", reason: "subscription" };
  const rolling = meterOf(go.rolling);
  const weekly = meterOf(go.weekly);
  const monthly = meterOf(go.monthly);
  // The schema promises all three meters. A partial payload is not a Go
  // subscription this plugin can describe safely.
  if (rolling === undefined || weekly === undefined || monthly === undefined) {
    return { kind: "none", reason: "subscription" };
  }
  const workspace = workspaceOf(value);
  return {
    kind: "ok",
    quota: {
      ...(workspace !== undefined ? { workspace } : {}),
      rolling,
      weekly,
      monthly,
      observedAt: now,
    },
  };
}
//# sourceMappingURL=quota.js.map
