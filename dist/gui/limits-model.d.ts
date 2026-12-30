/**
 * What the usage window's Limits view shows, from the quota snapshot: one card per provider
 * account with its rows, its error, how long ago it was checked and the "serves the current
 * model" mark; the session's tokens; and when the providers were last checked. Pure.
 *
 * Providers and rows come from `visibleGroups` with the sidebar's order and your row names, as
 * the TUI's Limits tab picks them, but with `words.detail` and `words.onlyCurrentModel` as set.
 * Each row's words come from `rowFacts` with full names, the reset words, the even-use mark when
 * `layout.evenUse` is on, and every pace word; its bar level from `barLevel`.
 */
import type { QuotaSnapshot, Words } from "../core/types.js";
import { settingsFromValues } from "../settings/display.js";
import { type Level } from "../view/format.js";
import { type RowFacts } from "../view/row-facts.js";
import { type RowSettings } from "../view/select.js";
/** The settings the usage window reads, from the snapshot's settings, else their defaults. */
export type GuiDisplay = {
  words: Words;
  colors: {
    levelBy: "left" | "pace";
    warningBelow: number;
    lowBelow: number;
  };
  evenUse: boolean;
  rows: RowSettings;
};
export type LimitRow = RowFacts & {
  /** The bar's level; undefined for a row without a percent. */
  level?: Level;
  /** When it resets, for a row with a percent and a reset time. */
  resetsAtMs?: number;
  /** Extra context line for a row with a known total, e.g. a week's credits and daily share. */
  note?: string;
};
export type LimitCard = {
  id: string;
  providerId: string;
  name: string;
  account?: string;
  /** Why the provider's last check failed. */
  error?: string;
  /** "checked 4 min ago": how old its rows are; undefined before its first good check. */
  checked?: string;
  /** The provider serves the session's current model; false when the snapshot doesn't say. */
  current: boolean;
  rows: LimitRow[];
  /** A reserved slot for a provider not connected yet; it renders one muted line. */
  placeholder?: boolean;
};
export type SessionStrip = {
  /** True when the counts include the session's subagents (`words.sessionTokens` "tree"). */
  tree: boolean;
  input: string;
  cached: string;
  output: string;
};
/** The settings the window reads: the snapshot's words and settings values, else the defaults. */
export declare function displayOf(
  snapshot: QuotaSnapshot | undefined,
  preview?: ReturnType<typeof settingsFromValues>,
): GuiDisplay;
/** The cards of the Limits view, in the sidebar's order; with `providerId`, that provider's only.
 *  Reserved providers missing from the snapshot join the end so their slot stays visible. */
export declare function limitCards(
  snapshot: QuotaSnapshot,
  display: GuiDisplay,
  nowMs: number,
  providerId?: string,
): LimitCard[];
/**
 * How a row writes when it resets: weekday and time ("Mon 03:00"), with the month and day too
 * when the reset is more than 6 days away, so it can't read as the coming week.
 */
export declare function resetAtFormat(
  resetsAtMs: number,
  nowMs: number,
): Intl.DateTimeFormatOptions;
/** The providers the Limits view can filter by, in the snapshot's order: [id, name]. */
export declare function limitProviders(snapshot: QuotaSnapshot): Array<[string, string]>;
/** The session's tokens, when the snapshot has them (it does for a watched session). */
export declare function sessionStrip(
  snapshot: QuotaSnapshot,
  words: Words,
): SessionStrip | undefined;
