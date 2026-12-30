/**
 * 官方人民币牌价（元 / 百万 tokens），本 fork 的定价基准——显示层与成本估算统一人民币结算。
 *
 * 数据来源（2026-12-30 人工核对官网）：
 * - 智谱开放平台定价页 https://docs.bigmodel.cn/cn/guide/start/pricing 、https://www.bigmodel.cn/pricing
 *   （标准价；GLM-5.3-Flash 限时五折活动价未计入，估算按长期标准价）
 * - DeepSeek 官方价格页 https://api-docs.deepseek.com/zh-cn/quick_start/pricing
 *   （高峰时段价：工作日 9:00–12:00、14:00–18:00；空闲时段为半价，估算按高峰价不低估）
 * - 缓存存储：智谱当前限时免费、DeepSeek 自动缓存不收费，均记 0。
 * - oMLX 本地模型免费，不入表（tokens 照常统计，成本记 0）。
 *
 * 未入表的模型回落 models.dev 美元价 × `CNY_PER_USD` 折算成人民币（估算口径）。
 */
import type { CostBuckets } from "./modelsdev-pricing.js";

/** 2026-12-30 中国外汇交易中心人民币汇率中间价：1 美元 = 6.6998 人民币。 */
export const CNY_PER_USD = 6.6998;

const OFFICIAL_CNY_PRICES: Readonly<Record<string, Readonly<Record<string, CostBuckets>>>> = {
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
export function officialCnyCost(providerId: string, modelId: string): CostBuckets | null {
  return OFFICIAL_CNY_PRICES[providerId]?.[modelId] ?? null;
}

/** Providers this table prices directly; pricing-key's provider recognition treats them as known. */
export const OFFICIAL_CNY_PROVIDER_IDS = Object.keys(OFFICIAL_CNY_PRICES);

/** USD per 1M tokens → CNY per 1M tokens（models.dev 一类美元数据源的统一折算口径）。 */
export function cnyFromUsdPerMillion(cost: CostBuckets): CostBuckets {
  return Object.fromEntries(
    Object.entries(cost).map(([key, value]) => [
      key,
      typeof value === "number" ? value * CNY_PER_USD : value,
    ]),
  ) as CostBuckets;
}
