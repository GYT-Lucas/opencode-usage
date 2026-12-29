import { type FixedContextRowKey, type FixedContextState } from "./fixed-context.js";
import { type NativeBlock, type NativeView } from "./view-model.js";
/** Native blocks for the merged Context section (live snapshot + Setup & rules + growth). */
export declare function contextBlocks(state: FixedContextState): NativeBlock[];
export declare function contextRowDetailView(
  state: FixedContextState,
  rowKey: FixedContextRowKey,
): NativeView;
