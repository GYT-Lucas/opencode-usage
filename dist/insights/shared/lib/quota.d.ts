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
export declare const QUOTA_VIEW: "go";
export declare const QUOTA_POLL_MS = 60000;
/** The host does not expose the paid plan; this is the conservative default. */
export declare const DEFAULT_QUOTA_NAME = "OpenCode Go";
/** The percentage at which a meter or the forecast starts to warn. */
export declare const QUOTA_WARNING_PERCENT = 90;
/**
 * The subscription label shown in the UI. The host's usage payload has no
 * `planType` (Go and Go Plus share the same meters), so an explicit
 * `quotaName` wins; otherwise use the provider's display name if the host
 * provides one, and finally the full default name.
 */
export declare function quotaNameOf(
  explicit?: string | undefined,
  providerName?: string | undefined,
): string;
export type GoMeter = {
  percent: number;
  limited: boolean;
  resetsAt: number;
};
export type GoWorkspace = {
  id: string;
  name?: string | undefined;
  usageURL?: string | undefined;
};
export type GoQuota = {
  workspace?: GoWorkspace | undefined;
  rolling: GoMeter;
  weekly: GoMeter;
  monthly: GoMeter;
  observedAt: number;
};
/** What a successful or explanatory quota read means for the UI. */
export type QuotaFetch =
  | {
      kind: "ok";
      quota: GoQuota;
    }
  | {
      kind: "none";
      reason: "console" | "subscription";
    };
/** Reactive quota state shared by the TUI panel and sidebar. */
export type QuotaResource = {
  readonly state: () => QuotaFetch | undefined;
  readonly loading: () => boolean;
  readonly error: () => string | undefined;
  readonly refresh: () => void;
};
/** How urgent the projected monthly usage is. */
export type QuotaSeverity = "normal" | "warning" | "danger";
export type MonthlyForecast = {
  /** Inferred start of the monthly cycle. */
  startAt: number;
  /** Monthly reset reported by the host. */
  endAt: number;
  elapsedMs: number;
  remainingMs: number;
  /** Percentage points used per day over the cycle so far. */
  ratePerDay: number;
  /** Percentage at the reset if the current pace continues. */
  projectedPercent: number;
  /** When the monthly allowance reaches 100% before the reset. */
  exhaustAt?: number | undefined;
  /** The meter is already limited or at 100%. */
  reached: boolean;
  /** The cycle has run long enough for the projection to mean something. */
  available: boolean;
  /** The limit is expected before the reset. */
  willExhaust: boolean;
  /** Colour band for the projection: warning from 90%, danger at 100%. */
  severity: QuotaSeverity;
};
export type QuotaChart = {
  /** Whole percentage used now, clamped to 0-100. */
  current: number;
  /** Whole percentage at the reset, clamped to 0-100. */
  forecast: number;
  /** Whole percentage at the reset, rounded but not clamped: 105 when the projection passes the limit. */
  projectedPercent: number;
  /** Percentage points used per day over the cycle so far. */
  ratePerDay: number;
  /** Percentage points left at the reset. */
  headroom: number;
  /** The projection goes past 100%. */
  over: boolean;
  /** The meter is already at 100%; the projection is not useful. */
  reached: boolean;
  available: boolean;
  /** Monthly reset reported by the host. */
  resetsAt: number;
  exhaustAt?: number | undefined;
  severity: QuotaSeverity;
};
/**
 * The start of the cycle that ends at `endAt`, assuming the paid period has
 * the same day in the previous month. A shorter previous month uses its last
 * day, so 31 March maps to 28/29 February instead of overflowing into March.
 */
export declare function previousCycleStart(endAt: number): number;
/**
 * Project the month's percentage to its reset from the cycle's average pace.
 * The projection is intentionally simple: with one observation per window it
 * is the only honest forecast the host data supports. It never invents a
 * sample history.
 */
export declare function forecastMonthly(meter: GoMeter, now: number): MonthlyForecast;
/**
 * How urgent a current meter is: danger at the limit, warning from the same
 * 90% band the forecast uses. The text always carries the number too.
 */
export declare function meterSeverity(meter: GoMeter): QuotaSeverity;
/** The most urgent of the three live meters. */
export declare function metersSeverity(quota: GoQuota): QuotaSeverity;
/**
 * The most urgent of the live meters and the monthly forecast. The header
 * badge uses it so the session spend follows the allowance state.
 */
export declare function quotaSeverity(quota: GoQuota, now: number): QuotaSeverity;
/** The values a bar chart needs, with the projection clamped to the track. */
export declare function quotaChart(meter: GoMeter, now: number): QuotaChart;
/** A ten-cell ASCII bar that fits the TUI panel and the sidebar. */
export declare function quotaBar(percent: number, width?: number): string;
/** `15 Dec 2026 22:06` in the user's local time, or a fixed zone in tests. */
export declare function formatRenewal(at: number, timeZone?: string | undefined): string;
/** `15 Dec 22:06` for the narrow sidebar. */
export declare function formatRenewalCompact(at: number, timeZone?: string | undefined): string;
/** `in 2d 4h`; a reset in the past reads `due`. */
export declare function formatCountdown(at: number, now: number): string;
/** The status line shared by the TUI and the chart. */
export declare function quotaStatus(quota: GoQuota): string;
/** Validate and normalize the endpoint payload; exported for tests. */
export declare function normalizeQuota(data: unknown, now?: number): QuotaFetch;
export type QuotaLocation = {
  directory?: string | undefined;
};
