import { type LineFields, type LineLabels, type TurnTotalsView } from "./core.js";
/**
 * The settings shared by the server, the TUI and the desktop app.
 *
 * The server keeps the canonical object in its plugin storage and exposes it
 * over the settings RPC; every client edits the same value and receives the
 * update live. Nothing here is read from `opencode.json(c)`: that file only
 * declares the package, so the TUI and the Desktop can no longer disagree
 * about what the plugin is configured to do.
 */
export type UsageSettings = {
  /** Master switch: off hides the views and stops the recorder. */
  enabled: boolean;
  /** Record new usage events. Off keeps the history and views available. */
  capture: boolean;
  /** Price the steps the host reports as free, and show the estimates. */
  pricing: boolean;
  /** How a turn counts prompt usage: its last step, or the sum of every step. */
  turnTotals: TurnTotalsView;
  /** Telemetry line field toggles. */
  fields: LineFields;
  /** Telemetry line label overrides. */
  labels: LineLabels;
  /** Show the `/usage-insights` panel and its commands. */
  panel: boolean;
  /** TUI only: show the per-prompt history in the session sidebar. */
  sidebar: boolean;
  /** How many turns the TUI sidebar and the Desktop Turns tab show. */
  sidebarTurns: number;
  /** Read the host's OpenCode Go allowance and show the `go` view. */
  quota: boolean;
  /** Full subscription label; an empty string uses the host/provider default. */
  quotaName: string;
  /** Write `[usage-insights]` diagnostic lines to the server log file. */
  debug: boolean;
};
/**
 * A partial write. The client sends only what changed, so two windows editing
 * different sections cannot overwrite each other's values.
 */
export type UsageSettingsPatch = {
  enabled?: boolean | undefined;
  capture?: boolean | undefined;
  pricing?: boolean | undefined;
  turnTotals?: TurnTotalsView | undefined;
  fields?: Partial<LineFields> | undefined;
  labels?: Partial<LineLabels> | undefined;
  panel?: boolean | undefined;
  sidebar?: boolean | undefined;
  sidebarTurns?: number | undefined;
  quota?: boolean | undefined;
  quotaName?: string | undefined;
  debug?: boolean | undefined;
};
/**
 * Server policy that is not a user setting. It is read from the environment
 * (see `serverPolicy`) and returned read-only to the clients so the panel can
 * hide destructive actions that the server would reject anyway.
 */
export type ServerPolicy = {
  /** Allow prune, wipe, vacuum and backfill over the RPC. */
  maintenance: boolean;
  /** Return the absolute database path in the `db` view. */
  exposePaths: boolean;
};
/** The object every settings RPC method and event carries. */
export type UsageSettingsEnvelope = {
  settings: UsageSettings;
  policy: ServerPolicy;
};
/** The storage key in the plugin's server-side KV namespace. */
export declare const SETTINGS_STORAGE_KEY = "settings";
/** Longest label the line and the settings editors accept. */
export declare const MAX_LABEL_LENGTH = 80;
/** Longest subscription label the allowance blocks accept. */
export declare const MAX_QUOTA_NAME_LENGTH = 120;
/** The default history depth, shared with the previous option's default. */
export declare const DEFAULT_SIDEBAR_TURNS = 8;
export declare const DEFAULT_SERVER_POLICY: ServerPolicy;
export declare const DEFAULT_USAGE_SETTINGS: UsageSettings;
/** A fresh copy of the built-in settings, safe for an editor to mutate. */
export declare function defaultUsageSettings(): UsageSettings;
/** The default envelope, used before the first `get` answers or when it fails. */
export declare function defaultSettingsEnvelope(policy?: ServerPolicy): UsageSettingsEnvelope;
/**
 * Fills missing or invalid fields with defaults. The server uses it when it
 * reads storage and both clients use it on every RPC payload, so a partial or
 * older value can never break the line, the panel or an editor.
 */
export declare function sanitizeUsageSettings(value: unknown): UsageSettings;
export declare function sanitizeServerPolicy(value: unknown): ServerPolicy;
/** Reads the `{ settings, policy }` envelope used by the RPC methods and event. */
export declare function sanitizeSettingsEnvelope(value: unknown): UsageSettingsEnvelope;
/**
 * Merges a patch into the current value. Unknown or invalid entries are
 * dropped by the final sanitize; an invalid field never replaces a good one.
 */
export declare function mergeUsageSettings(
  current: UsageSettings,
  patch: UsageSettingsPatch,
): UsageSettings;
/** Combines two patches, merging the nested line objects instead of replacing them. */
export declare function mergeUsagePatches(
  a: UsageSettingsPatch | undefined,
  b: UsageSettingsPatch | undefined,
): UsageSettingsPatch;
/** The values a renderer derives from the settings. */
export type ResolvedUsageSettings = {
  format: {
    labels: LineLabels;
    fields: LineFields;
    turnTotals: TurnTotalsView;
    estimates: boolean;
  };
  sidebarTurns: number;
  quotaName: string | undefined;
};
/** Normalizes the raw settings for the line, the panel and the sidebar. */
export declare function resolveUsageSettings(settings: UsageSettings): ResolvedUsageSettings;
/** A valid history depth typed in a settings editor. */
export declare function isValidSidebarTurns(raw: string): boolean;
export declare function parseSidebarTurns(raw: string): number | undefined;
/**
 * Server policy from the environment. These are deliberately not editable
 * over the RPC: `maintenance` is a safety switch for a server reachable from
 * another machine, and `exposePaths` controls whether filesystem paths leave
 * the server at all.
 */
export declare function serverPolicy(env: Record<string, string | undefined>): ServerPolicy;
