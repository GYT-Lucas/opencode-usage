import {
  type LineFields,
  type LineLabels,
  type Totals,
  type TurnStats,
  type TurnTotalsView,
} from "./core.js";
import { type LinePart, type RuntimeMessage } from "./line.js";
import type { PriceFn } from "./pricing.js";
/**
 * Pure view helpers for the desktop badge. The badge label is the session's
 * recorded totals, the same aggregation the Turns insights summary shows; the
 * tooltip line is computed from the server-synced transcript exactly like the
 * TUI line.
 */
export type GuiLineOptions = {
  labels?: Partial<LineLabels> | undefined;
  fields?: Partial<LineFields> | undefined;
  turnTotals?: TurnTotalsView | undefined;
  estimates: boolean;
};
/** What the header badge renders: the label plus the full line as hover text. */
export type GuiBadge = {
  label: string;
  title: string;
};
export type GuiLineInput = {
  messages: readonly RuntimeMessage[];
  session: Totals | undefined;
  status: "idle" | "running" | undefined;
  price?: PriceFn | undefined;
};
export declare function lineFor(input: GuiLineInput): TurnStats | undefined;
/** The inputs of the header badge: one mounted session, read lazily. */
export type GuiBadgeInput = {
  status: "idle" | "running" | undefined;
  messages: () => readonly RuntimeMessage[];
  /** The session's recorded totals, the same aggregate as Turns insights. */
  totals: () => Totals | undefined;
  price?: (() => PriceFn | undefined) | undefined;
};
/**
 * The header badge for a mounted session. The label is the session's
 * accumulated spend in every state, the same number as the Turns insights
 * session block; the tooltip keeps the finished turn's details while idle.
 * Turning the session field off restores the old per-turn badge (hidden while
 * a turn runs).
 */
export declare function badgeForSession(
  input: GuiBadgeInput,
  options: GuiLineOptions,
): GuiBadge | undefined;
/** The badge's cost-only label, or undefined when the cost field is off. */
export declare function badgeLabel(
  stats: TurnStats | undefined,
  options: GuiLineOptions,
): string | undefined;
/** The session-only tooltip: the running badge, or the idle fallback. */
export declare function sessionTextFor(totals: Totals, options: GuiLineOptions): string;
export declare function linePartsFor(
  stats: TurnStats | undefined,
  options: GuiLineOptions,
): LinePart[];
export declare function lineTextFor(stats: TurnStats | undefined, options: GuiLineOptions): string;
