import type { PanelLine, PanelPart, PanelRow, PanelTone } from "./panel-data.js";
/**
 * Text graphics shared by every view, in the TUI and in OpenCode Desktop.
 *
 * A panel line is monospace text with coloured runs (`parts`). These helpers
 * build the same primitives everywhere — stacked composition bars, mini bars
 * in tables, column charts and the cache-loss marker — so one view cannot
 * drift visually from another.
 */
export declare const BLOCK_FULL = "\u2588";
export declare const BLOCK_TRACK = "\u2591";
export declare const LOSS_MARK = "\u26A0";
export declare const LOSS_LEGEND = "\u26A0 \u7F13\u5B58\u4E22\u5931";
/** The threshold where a cache hit reads as healthy (success) rather than warning. */
export declare const HIT_GOOD = 0.85;
export declare function hitTone(hit: number | undefined): PanelTone;
/** Merge adjacent runs with the same tone and drop empty runs. */
export declare function mergeParts(parts: readonly PanelPart[]): PanelPart[];
export declare function textOf(parts: readonly PanelPart[]): string;
/** One rich panel line. `text` is always the concatenation of its parts. */
export declare function richLine(
  parts: readonly PanelPart[],
  extra?: Omit<PanelLine, "text" | "parts">,
): PanelLine;
export declare function plainLine(
  text: string,
  tone?: PanelTone,
  extra?: Omit<PanelLine, "text" | "tone">,
): PanelLine;
export declare function part(text: string, tone?: PanelTone): PanelPart;
export declare function spaces(width: number, tone?: PanelTone): PanelPart;
/** `label` muted and `value` in the requested tone, as one stat item. */
export declare function stat(
  label: string,
  value: string | readonly PanelPart[],
  valueTone?: PanelTone,
): PanelPart[];
/** Slice rich parts to a character budget. */
export declare function sliceParts(parts: readonly PanelPart[], width: number): PanelPart[];
/** Truncate rich parts to width, adding `…` in the last run when needed. */
export declare function truncateRich(parts: readonly PanelPart[], width: number): PanelPart[];
/** Pack rich items into lines separated by ` · `, wrapping within `width`. */
export declare function packParts(
  items: readonly (readonly PanelPart[])[],
  width: number,
  options?: {
    separator?: string;
    indent?: string;
    firstIndent?: string;
    separatorTone?: PanelTone;
  },
): PanelLine[];
/** Slice rich parts starting at a character offset, keeping each run's tone. */
export declare function sliceByText(parts: readonly PanelPart[], offset: number): PanelPart[];
export type BarSegment = {
  value: number;
  tone: PanelTone;
  char?: string;
};
/**
 * A horizontal stacked bar. Segments fill their proportional share of `width`;
 * a `track` remainder (for meters whose parts do not sum to the whole) is drawn
 * with `░` in the muted tone.
 */
export declare function stackedBar(
  segments: readonly BarSegment[],
  width: number,
  options?: {
    track?: boolean;
    trackChar?: string;
    emptyTone?: PanelTone;
  },
): PanelPart[];
/** Fill a meter bar: `█` for the value, `░` for the track. */
export declare function meterBar(
  ratio: number | undefined,
  width: number,
  tone: PanelTone,
): PanelPart[];
/** Legend items: coloured swatch + label, suitable for `packParts`. */
export declare function legendParts(
  items: readonly {
    label: string;
    tone: PanelTone;
    swatch?: string;
  }[],
): PanelPart[][];
export declare function legendItem(label: string, tone: PanelTone, swatch?: string): PanelPart[];
export declare function lossLegendItem(): PanelPart[];
export type ChartColumn = {
  /** Total height of the column. */
  total: number;
  /** Bottom-to-top segments; defaults to one `accent` segment equal to `total`. */
  segments?:
    | readonly {
        value: number;
        tone: PanelTone;
      }[]
    | undefined;
};
export type ChartLayout = {
  count: number;
  colWidth: number;
  gap: number;
  used: number;
  center: (index: number) => number;
  start: (index: number) => number;
};
export type ChartOptions = {
  width: number;
  height?: number;
  max?: number;
  /** One-based or zero-based indices of columns that lost cache reuse. */
  losses?: readonly number[];
  /** Shown above the chart in the warning tone when there are losses. */
  lossMark?: boolean;
};
export type ChartResult = {
  lines: PanelLine[];
  layout: ChartLayout;
};
/**
 * A compact vertical column chart rendered as text rows. Heights use partial
 * block glyphs so a three-row chart still reads as bars. A stacked column keeps
 * its bottom-to-top segment colours; a loss marker row (`⚠`, warning) is the
 * same in every view that shows cache losses.
 */
export declare function chartColumns(
  input: readonly ChartColumn[],
  options: ChartOptions,
): ChartResult;
/** Axis labels placed under a chart layout (first, optional middle, last). */
export declare function chartAxis(
  layout: ChartLayout,
  labels: readonly {
    index: number;
    text: string;
  }[],
  width: number,
): PanelLine[];
/** A horizontal percentile range bar: dim before p50, solid p50→p90, tail to p99. */
export declare function rangeBarParts(
  p50: number | undefined,
  p90: number | undefined,
  p99: number | undefined,
  max: number,
  width: number,
  tone?: PanelTone,
): PanelPart[];
/** A horizontal chart of one bar per item, rendered as text rows inside a table-like layout. */
export declare function barCell(
  ratio: number | undefined,
  text: string,
  width: number,
  tone?: PanelTone,
): PanelPart[];
/** Paint a value with the cache-hit threshold colour. */
export declare function hitParts(hit: number | undefined, text: string): PanelPart[];
/** A loss marker item for tables (same symbol and tone everywhere). */
export declare function lossTag(reason?: string): PanelPart[];
/** Assemble one rich row from already padded/truncated cell parts. */
export declare function joinCells(cells: readonly PanelPart[][], separator?: string): PanelPart[];
export declare function padParts(
  parts: readonly PanelPart[],
  width: number,
  align?: "left" | "right",
): PanelPart[];
export declare function rowExtra(row: PanelRow | undefined): Pick<PanelLine, "row">;
