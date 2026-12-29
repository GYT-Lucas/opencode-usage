/**
 * What the GUI's always-on surfaces show, from the quota snapshot and its settings
 * (`surface-settings.ts`). Pure. Every surface picks its providers and rows as its TUI
 * counterpart does, with the same helpers: `visibleGroups` for what a surface hides, its orders
 * and your row names, `pickRow` and `windowFor` for the one row a provider shows, and `rowFacts`
 * for each row's words.
 *
 * - The Quota panel is the TUI sidebar: `sidebar.*`, open; `collapsed.*`, folded.
 * - The titlebar pill is the collapsed sidebar: `collapsed.*`.
 * - The bottom strip is the status line: the same providers, rows and detail levels, laid out in
 *   pixels (`stripLayout`) as `view/text.ts` lays out the TUI's in columns.
 * - The composer pill is the status line's "one provider" detail, for the provider that serves
 *   the session's current model, with its pace.
 * - A quota toast draws the open panel's rows for the toast's providers (`toastView`).
 *
 * Colors follow the TUI's color settings: a role's named color is a CSS variable of the app's
 * theme (`style.ts`), a "#rrggbb" stays fixed, and "bar" takes the row's level color.
 */
import type { QuotaSnapshot, Words } from "../core/types.js";
import { type SurfaceSettings } from "../settings/display.js";
import { type Level } from "../view/format.js";
import { type Place, type RowFacts } from "../view/row-facts.js";
import { type ColorRole, type ToastInput } from "../view/text.js";
export type SurfaceRow = RowFacts & {
  /** The bar's level; undefined for a row without a percent. */
  level?: Level;
};
/** One provider account on a surface. */
export type SurfaceGroup = {
  id: string;
  providerId: string;
  /** The provider's name ("Claude"). */
  name: string;
  /**
   * The name the one-row surfaces show: with its account ("Claude (work)") only when the surface
   * shows several accounts of the provider, as on the status line.
   */
  title: string;
  account?: string;
  /** Why its last check failed. */
  error?: string;
  /** Never checked yet. */
  unchecked: boolean;
  rows: SurfaceRow[];
};
/** What a surface's rows take from the settings: their colors, the bar shape, and the words. */
export type RowSettings = Pick<SurfaceSettings, "colors" | "layout" | "words">;
/**
 * Where a row's bar fills to and where its even-use mark sits, in percent of the bar's width:
 * the share the words show, as `barSegments` draws the TUI's bars. With `words.percent` "used"
 * both read from the left by the share used; the mark is undefined when the row has none.
 */
export declare function barPositions(
  words: Words,
  row: Pick<RowFacts, "percent" | "evenLeft">,
): {
  fill: number;
  even?: number;
};
/** A group with the one row a provider shows on the one-row surfaces. */
export type PickedGroup = Omit<SurfaceGroup, "rows"> & {
  row?: SurfaceRow;
  valueSeparator?: string;
};
export type PanelView = {
  groups: SurfaceGroup[];
  /** "12.3K in · 2.10K out" when `sidebar.sessionTokens` is on and the snapshot has them. */
  session?: string;
  /** "⚠ low cache: 35% (claude-sonnet-5)" for the session's model with a low cache hit. */
  lowCache?: string;
};
/** The open Quota panel: the sidebar's providers and rows, then the session's tokens. */
export declare function panelView(
  snapshot: QuotaSnapshot,
  settings: SurfaceSettings,
  nowMs: number,
): PanelView;
/**
 * A quota toast's rows as the open panel draws them: the toast's providers and rows, each
 * percent with its word ("65% left", the toast's title has none), then the session's tokens when
 * the toast shows them.
 */
export declare function toastView(input: ToastInput): PanelView;
/**
 * The one-row surfaces' providers (`collapsed`: the folded panel and the titlebar pill;
 * `statusLine`: the composer pill), each with the row its window setting picks, its percent as
 * the collapsed sidebar and the status line write it, and "runs out in" when that surface shows
 * it. `place` changes the percent and pace words, as the status line's "one" detail does.
 */
export declare function pickedGroups(
  snapshot: QuotaSnapshot,
  settings: SurfaceSettings,
  surface: "collapsed" | "statusLine",
  nowMs: number,
  place?: Partial<Pick<Place, "percent" | "pace">>,
): PickedGroup[];
/** The folded panel's title counts: providers (one per provider, any accounts) and errors. */
export declare function providerCounts(groups: readonly PickedGroup[]): {
  providers: number;
  errors: number;
};
/**
 * The provider of the session's current model as the composer pill shows it: the first such
 * provider the status line shows, with the row its window setting picks, its percent with its
 * word, and every pace word.
 * Undefined when the snapshot doesn't say which providers serve the model, or none of them shows.
 */
export declare function currentModelPick(
  snapshot: QuotaSnapshot,
  settings: SurfaceSettings,
  nowMs: number,
): PickedGroup | undefined;
/**
 * "Claude 30%": a one-row surface's text for a group, with its row's name when `withName`, then
 * its error or `unchecked` when it has no percent, then its pace words in parentheses.
 */
export declare function pickedText(
  group: PickedGroup,
  unchecked: string,
  withName?: boolean,
): string;
/**
 * When `statusLine.strip` is on, the bottom strip shows on Home if `statusLine.home` is on.
 * In a session it shows when the status line is on and `statusLine.withSidePanel` lets it show
 * next to the Quota tab, or the tab is not on screen. The TUI's `statusLine.withSidebar` does not
 * apply here.
 */
export declare function statusStripShows(
  settings: SurfaceSettings,
  where: {
    home: boolean;
    panelOnScreen: boolean;
  },
): boolean;
/** The pill above the message box shows: the status line is on and `statusLine.composerPill` is. */
export declare function composerPillShows(settings: SurfaceSettings): boolean;
/** The status line's detail levels, most first: what each provider on the bottom strip shows. */
export type StripDetail = "full" | "bar" | "reset" | "numbers";
export declare const STRIP_DETAILS: readonly StripDetail[];
export type StripLayout = {
  detail: StripDetail;
  /** The first provider shown (the strip pages when not all of them fit). */
  start: number;
  /** How many providers show from `start`. */
  count: number;
  /** Providers after the shown ones: the "+N ›" button. */
  hiddenAfter: number;
};
/**
 * The bottom strip's providers for its room in pixels, as `statusLayout` lays out the TUI's
 * status line in columns: the most detail that fits every provider ("numbers" when none does),
 * or the detail the setting fixes, then the providers that fit from `start`, keeping room for
 * the "‹" and "+N ›" buttons. The first of them always shows, cut at the strip's edge. Before
 * the strip has measured anything (`room` 0), every provider shows in full.
 */
export declare function stripLayout(input: {
  /** Each provider's width at each detail level. */
  widths: Record<StripDetail, readonly number[]>;
  separator: number;
  previous: number;
  next: number;
  room: number;
  start: number;
  detail: StripDetail | "auto";
}): StripLayout;
/** The composer pill's tone for a row's level. */
export declare function levelTone(
  level: Level | undefined,
): "success" | "warning" | "danger" | undefined;
/** A group's tone: "danger" when its check failed, else its row's level. */
export declare function groupTone(group: PickedGroup): "success" | "warning" | "danger" | undefined;
/** Resolve fixed colors and bar aliases before the host maps a name to its theme. */
export declare function surfaceColor(
  settings: Pick<SurfaceSettings, "colors">,
  role: ColorRole | "bar",
  percent?: number,
  paceLevel?: Level,
): string;
/** The bar color for a percent left, by the row's pace when the bar colors follow pace. */
export declare function levelCss(
  settings: Pick<SurfaceSettings, "colors">,
  percent: number,
  paceLevel?: Level,
): string;
/** A role's color. A role set to "bar" takes the level color of the row's percent. */
export declare function roleCss(
  settings: Pick<SurfaceSettings, "colors">,
  role: ColorRole,
  percent?: number,
  paceLevel?: Level,
): string;
