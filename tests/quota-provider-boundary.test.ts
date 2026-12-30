import { describe, expect, it } from "vite-plus/test";

import { getProviders } from "../src/providers/registry.js";
import { SHIPPED_PRICE_LIST } from "./helpers/shipped-price-list.js";

describe("quota provider boundary", () => {
  it("models.dev pricing providers are all backed by quota provider support", () => {
    // fork 瘦身后 bundled 价目只留注册表里实际接的服务商（zai）；价目再出现没有
    // quota 探测的 provider 时此断言会失败，防止兜底数据与探测能力脱节。
    const quotaSet = new Set(getProviders().map((p) => p.id));
    const modelsDevProviders = Object.keys(SHIPPED_PRICE_LIST.providers);
    expect(modelsDevProviders.length).toBeGreaterThan(0);
    expect(modelsDevProviders.every((id) => quotaSet.has(id))).toBe(true);
  });
});
