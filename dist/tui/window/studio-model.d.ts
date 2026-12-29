/** Studio navigation and placement. Only edits to the existing surface settings leave the studio. */
import type { QuotaSnapshot } from "../../core/types.js";
import { type SurfaceSettings } from "../../settings/display.js";
import type { Surface } from "../../view/select.js";
import type { Segment } from "../../view/text.js";
import type { Typed } from "./option-line.js";
import type { SettingsEdit } from "./surface-editor.js";
export declare const PREVIEWS: readonly ["Live", "Warning", "Low", "Error"];
export type Preview = (typeof PREVIEWS)[number];
export type Part = Segment["role"] | "gap" | "session" | "runsOut";
export type Item =
  | {
      kind: "provider";
      id: string;
    }
  | {
      kind: "row";
      id: string;
      owner: string;
    }
  | {
      kind: "divider";
      slot: number;
    };
export type Target = {
  part: Part;
  item?: Item;
};
export type Source =
  | Item
  | {
      kind: "insert";
    };
export type Interaction =
  | {
      state: "browse" | "colors" | "presets" | "dropped";
    }
  | {
      state: "drag";
      source: Source;
      over?: number;
    }
  | {
      state: "rename";
      input: Omit<Typed, "placeholder"> & {
        id: string;
        value: string;
      };
      back: Interaction;
    }
  | {
      state: "search";
      query: string;
      cursor: number;
      back: Interaction;
    }
  | {
      state: "confirm";
      back: Interaction;
    };
export type Studio = {
  surface: Surface;
  preview: Preview;
  target:
    | Target
    | {
        part: "overview";
        item?: never;
      };
  overflow: "natural" | "simulate";
  start: number;
  triggers: "open" | "closed";
};
export declare function studioFor(surface?: Surface): Studio;
export declare function switchSurface(studio: Studio, surface: Surface): Studio;
export declare function flipPanel(studio: Studio): Studio;
export declare function itemKey(item: Item): string;
export declare function providerSlots(
  settings: SurfaceSettings,
  surface: Surface,
  snapshot?: QuotaSnapshot,
): string[];
/** Production folds consecutive dividers and drops trailing ones. Associate the last divider in
 * each break with the visible provider following it, even across hidden or offline providers. */
export declare function breaksBefore(slots: string[], visible: Set<string>): Map<string, number>;
export declare function offlineIds(
  settings: SurfaceSettings,
  surface: Surface,
  snapshot?: QuotaSnapshot,
): string[];
/** Visible destinations for drag and keyboard share the same ordered list. */
export type Placement = {
  providers: string[];
  rows: Map<string, string[]>;
  snapshot?: QuotaSnapshot;
};
/** Account groups can repeat a row or omit earlier windows. Moves use the saved
 * provider-wide order, followed by any unlisted rows in snapshot order. */
export declare function rowSlots(
  settings: SurfaceSettings,
  surface: Surface,
  placement: Placement,
  owner: string,
): {
  live: string[];
  slots: string[];
  visible: string[];
};
export declare function placeItem<T extends SurfaceSettings>(
  settings: T,
  surface: Surface,
  placement: Placement,
  source: Source,
  destination: number | Item,
): T;
export declare function hideItem(surface: Surface, item: Item): SettingsEdit;
export declare const TRIGGERS: string[];
export declare function inspector(part: Part, surface: Surface): string[];
/** A search result opens its inspector even if that element is currently hidden. */
export declare function searchStudio(
  studio: Studio,
  tab: string,
  id: string,
  snapshot?: QuotaSnapshot,
): {
  studio: Studio;
  interaction: {
    state: "browse" | "colors" | "presets" | "dropped";
  };
};
export declare function resume(mode: Interaction): Interaction;
