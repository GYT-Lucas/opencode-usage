/** USD per million tokens; reasoning uses output, omitted context means a base rate. */
export type ConfiguredUsageRate = Readonly<{
  input: number;
  output: number;
  reasoning: number;
  cache_read: number;
  cache_write: number;
  context?: number;
}>;
type ModelPrices = Readonly<Record<string, readonly ConfiguredUsageRate[]>>;
export type ConfiguredUsagePrices = Readonly<{
  providers: Readonly<Record<string, ModelPrices>>;
  /** Canonical JSON of sanitized prices only, independent of config paths and other fields. */
  fingerprint: string;
}>;
export declare const EMPTY_CONFIGURED_USAGE_PRICES: ConfiguredUsagePrices;
/** One frozen snapshot for a report location, with later explicit cost lists replacing earlier ones. */
export declare function loadConfiguredUsagePrices(
  directory: string,
): Promise<ConfiguredUsagePrices>;
export {};
