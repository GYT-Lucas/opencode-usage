/** 2026-12-30 中国外汇交易中心人民币汇率中间价：1 美元 = 6.6998 人民币。 */
export const CNY_PER_USD = 6.6998;
const OFFICIAL_CNY_PRICES = {
  zai: {
    "glm-5.4": { input: 8, output: 28, cache_read: 2, cache_write: 0 },
    "glm-5.3": { input: 8, output: 28, cache_read: 2, cache_write: 0 },
    "glm-5.3-flash": { input: 0.8, output: 2.8, cache_read: 0.23, cache_write: 0 },
    "glm-5.3-flashx": { input: 2, output: 7, cache_read: 0.57, cache_write: 0 },
    "glm-5.3-flashx-legal": { input: 2, output: 7, cache_read: 0.57, cache_write: 0 },
  },
  deepseek: {
    "deepseek-flash": { input: 2, output: 8, cache_read: 0.04, cache_write: 0 },
    "deepseek-v4-pro": { input: 9, output: 27, cache_read: 0.3, cache_write: 0 },
  },
};
/** Official list price in CNY per 1M tokens, or null when this table has no such model. */
export function officialCnyCost(providerId, modelId) {
  return OFFICIAL_CNY_PRICES[providerId]?.[modelId] ?? null;
}
/** Providers this table prices directly; pricing-key's provider recognition treats them as known. */
export const OFFICIAL_CNY_PROVIDER_IDS = Object.keys(OFFICIAL_CNY_PRICES);
/** USD per 1M tokens → CNY per 1M tokens（models.dev 一类美元数据源的统一折算口径）。 */
export function cnyFromUsdPerMillion(cost) {
  return Object.fromEntries(
    Object.entries(cost).map(([key, value]) => [
      key,
      typeof value === "number" ? value * CNY_PER_USD : value,
    ]),
  );
}
//# sourceMappingURL=official-cny-pricing.js.map
