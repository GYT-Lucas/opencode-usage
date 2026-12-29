/** Hit regions over production lines. Columns always refer to the quota text, excluding handles. */
import type { QuotaSnapshot } from "../../core/types.js";
import type { SurfaceSettings } from "../../settings/display.js";
import { type Line } from "../../view/text.js";
import { type Placement, type Preview, type Studio, type Target } from "./studio-model.js";
export type Region = Target & {
  start: number;
  end: number;
  step?: number;
};
export type CanvasRow = {
  line: Line;
  regions: Region[];
};
export type Canvas = {
  rows: CanvasRow[];
  placement: Placement;
  width: number;
  start: number;
  /** The status line scrolls by account, while reorder moves the whole provider. */
  statusProviders: string[];
};
export declare function previewSnapshot(
  snapshot: QuotaSnapshot,
  preview: Preview,
  colors: SurfaceSettings["colors"],
): QuotaSnapshot;
export declare function studioCanvas(
  snapshot: QuotaSnapshot,
  draft: SurfaceSettings,
  studio: Studio,
  room: number,
  nowMs: number,
): Canvas;
export declare function regionAt(row: CanvasRow | undefined, column: number): Region | undefined;
export declare function regionId(region: Region): string;
