/**
 * List-price arithmetic for models the host reported as costing nothing.
 *
 * Prices come from the running OpenCode catalog (`ModelInfo.cost`) and are
 * expressed in USD per 1,000,000 tokens. This module mirrors the host's own
 * fallback exactly, so an estimate for a step reproduces what OpenCode would
 * have recorded before a provider started reporting `cost: 0`.
 *
 * Everything here takes plain objects: no host imports, so the rule can be
 * tested and reused by the recorder, the TUI line and the maintenance action.
 */
export type CostLike = {
  tier?:
    | {
        type?: string | undefined;
        size?: number | undefined;
      }
    | undefined;
  input?: number | undefined;
  output?: number | undefined;
  cache?:
    | {
        read?: number | undefined;
        write?: number | undefined;
      }
    | undefined;
};
/** The part of `ModelInfo` pricing needs, structurally. */
export type ModelInfoLike = {
  providerID?: string | undefined;
  modelID?: string | undefined;
  id?: string | undefined;
  cost?: readonly CostLike[] | undefined;
};
export type PriceTier = {
  /** Present only on a context-tiered price; an untiered price has no tier. */
  tier?:
    | {
        type?: string | undefined;
        size: number;
      }
    | undefined;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};
export type ModelPrice = {
  tiers: PriceTier[];
};
/** `providerID/modelID` to its prices. */
export type PriceTable = Map<string, ModelPrice>;
export type PriceRef = {
  providerID?: string | undefined;
  modelID?: string | undefined;
};
export type PriceTokens = {
  input?: number | undefined;
  output?: number | undefined;
  reasoning?: number | undefined;
  cacheRead?: number | undefined;
  cacheWrite?: number | undefined;
};
/** The estimate callback the recorder and the live line share. */
export type PriceFn = (ref: PriceRef, tokens: PriceTokens) => number | undefined;
/** Build the price table from the catalog the host exposes. */
export declare function priceTable(models: readonly ModelInfoLike[] | undefined): PriceTable;
export declare function priceOf(table: PriceTable, ref: PriceRef): ModelPrice | undefined;
/**
 * The list price of one step, or undefined when there is nothing to show.
 *
 * The rule is the host's `cost` fallback: the prompt is fresh input plus cache
 * reads and writes; the tier that applies is the largest context tier the
 * prompt is strictly above; otherwise the untiered price. A known model whose
 * applicable prices are all zero returns `0` (free, not an estimate); an
 * unknown model or no applicable tier returns `undefined`.
 */
export declare function costOf(
  table: PriceTable,
  ref: PriceRef,
  usage: PriceTokens,
): number | undefined;
