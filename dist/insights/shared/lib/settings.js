import { DEFAULT_FIELDS, DEFAULT_LABELS } from "./core.js";
import { clampTurnsLimit } from "./limits.js";
import { sanitizeText } from "./text.js";
/** The storage key in the plugin's server-side KV namespace. */
export const SETTINGS_STORAGE_KEY = "settings";
/** Longest label the line and the settings editors accept. */
export const MAX_LABEL_LENGTH = 80;
/** Longest subscription label the allowance blocks accept. */
export const MAX_QUOTA_NAME_LENGTH = 120;
/** The default history depth, shared with the previous option's default. */
export const DEFAULT_SIDEBAR_TURNS = 8;
const TURN_TOTALS = ["latest", "sum"];
const FIELD_KEYS = Object.keys(DEFAULT_FIELDS);
const LABEL_KEYS = Object.keys(DEFAULT_LABELS);
export const DEFAULT_SERVER_POLICY = {
  maintenance: true,
  exposePaths: false,
};
export const DEFAULT_USAGE_SETTINGS = {
  enabled: true,
  capture: true,
  pricing: true,
  turnTotals: "latest",
  fields: { ...DEFAULT_FIELDS },
  labels: { ...DEFAULT_LABELS },
  panel: true,
  sidebar: true,
  sidebarTurns: DEFAULT_SIDEBAR_TURNS,
  quota: true,
  quotaName: "",
  debug: false,
};
/** A fresh copy of the built-in settings, safe for an editor to mutate. */
export function defaultUsageSettings() {
  return {
    ...DEFAULT_USAGE_SETTINGS,
    fields: { ...DEFAULT_USAGE_SETTINGS.fields },
    labels: { ...DEFAULT_USAGE_SETTINGS.labels },
  };
}
/** The default envelope, used before the first `get` answers or when it fails. */
export function defaultSettingsEnvelope(policy = DEFAULT_SERVER_POLICY) {
  return { settings: defaultUsageSettings(), policy: { ...policy } };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function sanitizeSidebarTurns(value) {
  if (typeof value === "number" && Number.isFinite(value)) return clampTurnsLimit(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return clampTurnsLimit(parsed);
  }
  return DEFAULT_SIDEBAR_TURNS;
}
function sanitizeLabels(value) {
  const labels = { ...DEFAULT_LABELS };
  if (!isRecord(value)) return labels;
  for (const key of LABEL_KEYS) {
    const entry = value[key];
    if (typeof entry === "string") labels[key] = sanitizeText(entry, MAX_LABEL_LENGTH);
  }
  return labels;
}
function sanitizeFields(value) {
  const fields = { ...DEFAULT_FIELDS };
  if (!isRecord(value)) return fields;
  for (const key of FIELD_KEYS) {
    const entry = value[key];
    if (typeof entry === "boolean") fields[key] = entry;
  }
  return fields;
}
/**
 * Fills missing or invalid fields with defaults. The server uses it when it
 * reads storage and both clients use it on every RPC payload, so a partial or
 * older value can never break the line, the panel or an editor.
 */
export function sanitizeUsageSettings(value) {
  if (!isRecord(value)) return defaultUsageSettings();
  return {
    enabled: typeof value.enabled === "boolean" ? value.enabled : DEFAULT_USAGE_SETTINGS.enabled,
    capture: typeof value.capture === "boolean" ? value.capture : DEFAULT_USAGE_SETTINGS.capture,
    pricing: typeof value.pricing === "boolean" ? value.pricing : DEFAULT_USAGE_SETTINGS.pricing,
    turnTotals: TURN_TOTALS.includes(value.turnTotals)
      ? value.turnTotals
      : DEFAULT_USAGE_SETTINGS.turnTotals,
    fields: sanitizeFields(value.fields),
    labels: sanitizeLabels(value.labels),
    panel: typeof value.panel === "boolean" ? value.panel : DEFAULT_USAGE_SETTINGS.panel,
    sidebar: typeof value.sidebar === "boolean" ? value.sidebar : DEFAULT_USAGE_SETTINGS.sidebar,
    sidebarTurns: sanitizeSidebarTurns(value.sidebarTurns),
    quota: typeof value.quota === "boolean" ? value.quota : DEFAULT_USAGE_SETTINGS.quota,
    quotaName:
      typeof value.quotaName === "string"
        ? sanitizeText(value.quotaName.trim(), MAX_QUOTA_NAME_LENGTH)
        : DEFAULT_USAGE_SETTINGS.quotaName,
    debug: typeof value.debug === "boolean" ? value.debug : DEFAULT_USAGE_SETTINGS.debug,
  };
}
export function sanitizeServerPolicy(value) {
  if (!isRecord(value)) return { ...DEFAULT_SERVER_POLICY };
  return {
    maintenance:
      typeof value.maintenance === "boolean"
        ? value.maintenance
        : DEFAULT_SERVER_POLICY.maintenance,
    exposePaths:
      typeof value.exposePaths === "boolean"
        ? value.exposePaths
        : DEFAULT_SERVER_POLICY.exposePaths,
  };
}
/** Reads the `{ settings, policy }` envelope used by the RPC methods and event. */
export function sanitizeSettingsEnvelope(value) {
  return {
    settings: sanitizeUsageSettings(isRecord(value) ? value.settings : undefined),
    policy: sanitizeServerPolicy(isRecord(value) ? value.policy : undefined),
  };
}
/**
 * Merges a patch into the current value. Unknown or invalid entries are
 * dropped by the final sanitize; an invalid field never replaces a good one.
 */
export function mergeUsageSettings(current, patch) {
  const next = {
    ...current,
    ...(typeof patch.enabled === "boolean" ? { enabled: patch.enabled } : {}),
    ...(typeof patch.capture === "boolean" ? { capture: patch.capture } : {}),
    ...(typeof patch.pricing === "boolean" ? { pricing: patch.pricing } : {}),
    ...(TURN_TOTALS.includes(patch.turnTotals) ? { turnTotals: patch.turnTotals } : {}),
    ...(isRecord(patch.fields) ? { fields: { ...current.fields, ...patch.fields } } : {}),
    ...(isRecord(patch.labels) ? { labels: { ...current.labels, ...patch.labels } } : {}),
    ...(typeof patch.panel === "boolean" ? { panel: patch.panel } : {}),
    ...(typeof patch.sidebar === "boolean" ? { sidebar: patch.sidebar } : {}),
    ...(patch.sidebarTurns !== undefined ? { sidebarTurns: patch.sidebarTurns } : {}),
    ...(typeof patch.quota === "boolean" ? { quota: patch.quota } : {}),
    ...(typeof patch.quotaName === "string" ? { quotaName: patch.quotaName } : {}),
    ...(typeof patch.debug === "boolean" ? { debug: patch.debug } : {}),
  };
  return sanitizeUsageSettings(next);
}
/** Combines two patches, merging the nested line objects instead of replacing them. */
export function mergeUsagePatches(a, b) {
  if (a === undefined) return b ?? {};
  if (b === undefined) return a;
  return {
    ...a,
    ...b,
    ...(a.fields !== undefined || b.fields !== undefined
      ? { fields: { ...a.fields, ...b.fields } }
      : {}),
    ...(a.labels !== undefined || b.labels !== undefined
      ? { labels: { ...a.labels, ...b.labels } }
      : {}),
  };
}
/** Normalizes the raw settings for the line, the panel and the sidebar. */
export function resolveUsageSettings(settings) {
  return {
    format: {
      labels: settings.labels,
      fields: settings.fields,
      turnTotals: settings.turnTotals,
      estimates: settings.pricing,
    },
    sidebarTurns: clampTurnsLimit(settings.sidebarTurns),
    quotaName: settings.quotaName.trim() || undefined,
  };
}
/** A valid history depth typed in a settings editor. */
export function isValidSidebarTurns(raw) {
  const value = Number(raw);
  return raw.trim() !== "" && Number.isInteger(value) && value >= 1 && value <= 50;
}
export function parseSidebarTurns(raw) {
  if (!isValidSidebarTurns(raw)) return undefined;
  return clampTurnsLimit(Number(raw));
}
const TRUE_VALUES = new Set(["1", "true", "on", "yes", "y"]);
const FALSE_VALUES = new Set(["0", "false", "off", "no", "n"]);
function envFlag(value, fallback) {
  if (value === undefined || value.trim() === "") return fallback;
  const normalized = value.trim().toLowerCase();
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  return fallback;
}
/**
 * Server policy from the environment. These are deliberately not editable
 * over the RPC: `maintenance` is a safety switch for a server reachable from
 * another machine, and `exposePaths` controls whether filesystem paths leave
 * the server at all.
 */
export function serverPolicy(env) {
  return {
    maintenance: envFlag(env.OPENCODE_USAGE_INSIGHTS_MAINTENANCE, true),
    exposePaths: envFlag(env.OPENCODE_USAGE_INSIGHTS_EXPOSE_PATHS, false),
  };
}
//# sourceMappingURL=settings.js.map
