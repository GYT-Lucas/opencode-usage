import type { Database } from "bun:sqlite";
import {
  type DimensionKey,
  type Granularity,
  type LineFormatOptions,
  type PanelLine,
  type PanelRow,
  type PanelView,
  type RangeKey,
} from "../shared/lib/panel-data.js";
import type { NativeView } from "../shared/lib/view-model.js";
import { type CacheStats, type PairRow, type SwitchRow } from "./stats/aggregates.js";
import type { DbInfo } from "./stats/maintenance.js";
import { type Filters } from "./stats/queries.js";
/**
 * The panel's data assembly: read the database, run the queries the active view
 * needs and hand plain lines to the renderer. Kept out of the component so
 * every view can be asserted from an in-memory database, exactly as the CLI
 * report renders it.
 */
export type TurnsScope = "session" | "all";
/** Everything the panel shows, in one request object. */
export type PanelRequest = {
  db: Database;
  view: PanelView;
  range: RangeKey;
  filters: Filters;
  granularity: Granularity;
  turnsScope: TurnsScope;
  sort: string;
  sortDesc: boolean;
  sessionID: string;
  sessionStart: number | undefined;
  now: number;
  format?: LineFormatOptions | undefined;
  /** Drill-down target: when set, the panel shows this detail instead. */
  detail?: PanelRow | undefined;
  /** The database view's own state: where the file is and what it holds. */
  database?: DbInfo | undefined;
  /** Set when the last vacuum could not take the write lock. */
  busy?: boolean | undefined;
  /** `false` hides list-price estimates in every view. */
  estimates?: boolean | undefined;
  /** What the models view breaks down by. */
  dimension?: DimensionKey | undefined;
  /** `false` hides the maintenance actions from the native database view. */
  maintenance?: boolean | undefined;
  width: number;
};
/** Sorting options per view; the first is the default. */
export declare function detailLabel(row: PanelRow): string;
/** Build the panel lines for the request. Never throws: a failure is a line. */
export declare function buildPanel(request: PanelRequest): PanelLine[];
/**
 * Build the panel lines and the structured view model in one query pass.
 * The TUI and CLI keep calling `buildPanel`; the Desktop asks for both.
 */
export declare function buildPanelView(request: PanelRequest): {
  lines: PanelLine[];
  view: NativeView;
};
/** Token reuse per model, for the models view and the cache view. */
export declare function cacheByModel(pairs: readonly PairRow[]): Map<string, CacheStats>;
/** The switch summary per `modelKey`, as the models view reads it. */
export declare function switchesByModel(rows: readonly SwitchRow[]): Map<string, SwitchRow>;
