import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  answer,
  first,
  host,
  keyed,
  named,
  nodes,
  props,
  settle,
  type Tree,
} from "./helpers/rune-host.js";
import { REPORT } from "./helpers/usage-report.js";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const text = (tree: Tree) =>
  nodes(tree)
    .map((node) => node.text)
    .join(" ");
async function loaded(report = REPORT) {
  const h = host();
  h.calls[0].finish(answer("OpenAI"));
  await settle();
  h.commands.usage.run();
  h.call("usage").reply({ report });
  await settle();
  return h;
}
describe("Rune usage dialog", () => {
  it("renders one merged view where cost and tokens show together without a mode switch", async () => {
    const h = await loaded();
    // Cost leads the overview and the token total sits beside it.
    expect(text(h.status())).toMatch(/\$8\.00\s+5\.00K/u);
    // Both by-type cards render at once, and no mode pills remain.
    expect(text(h.status())).toContain("按类型列成本");
    expect(text(h.status())).toContain("按类型列 Token");
    expect(nodes(h.status()).filter((node) => node.key?.startsWith("mode."))).toEqual([]);
    const count = h.calls.length;
    expect(count).toBeGreaterThan(0);
    h.dispose();
  });
  it("keeps sibling keys unique throughout the dialog including Rune's default pill key", async () => {
    const h = await loaded();
    const usage = h.status();
    h.commands.quota.run();
    for (const tree of [usage, h.status()]) {
      for (const node of nodes(tree)) {
        const keys = (node.children ?? []).map((child) => child.key).filter(Boolean);
        expect(new Set(keys).size, keys.join(", ")).toBe(keys.length);
        expect(keys).not.toContain("pill");
      }
    }
    h.dispose();
  });
  it("scrolls the date row below the bars as a single column with space for the labels", async () => {
    const h = await loaded();
    const plot = keyed(h.status(), "plot");
    expect(plot.scrollX).toBe(true);
    expect(plot.children).toHaveLength(1);
    const inner = keyed(plot, "plot.inner");
    expect(inner).toMatchObject({ kind: "col", gap: 4 });
    const [bars, ticks] = inner.children!;
    expect(bars).toMatchObject({ kind: "row", w: inner.w });
    expect(ticks).toMatchObject({ kind: "row", w: inner.w });
    expect(ticks.children?.map((node) => node.text)).toEqual(["10月 25", "10月 26", "10月 27"]);
    expect(Number(plot.h)).toBeGreaterThanOrEqual(Number(bars.h) + 22);
    h.dispose();
  });
  it("rounds floating-point costs in both the daily tooltip and selected summary", async () => {
    const report = structuredClone(REPORT);
    report.models[0].days[0].costUsd = 0.24150000000000002;
    report.models[1].days[0].date = "2026-10-25";
    report.models[1].days[0].costUsd = 0.046799999999999994;
    const h = await loaded(report);
    const bar = keyed(h.status(), "day.2026-10-25");
    const summary = "2026-10-25 · Anthropic $0.2415 · OpenAI $0.0468 · 合计 $0.2883";
    expect(bar.help).toBe(summary);
    expect(bar.label).toBe(summary);
    bar.onPress!();
    expect(named(h.status(), summary)).toBeDefined();
    h.dispose();
  });
  it("opens the merged window, refreshes both sources and opens the native Settings page", async () => {
    const h = await loaded();
    expect(h.open).toHaveBeenCalledWith("quota");
    expect(h.call("usage")).toMatchObject({
      input: { range: "7d" },
      options: { directory: "/one", server: "local" },
    });
    expect(text(h.status())).toMatch(
      /总览.*API 估算 · 5 个会话.*\$8\.00.*1,234 请求数.*\$1\.50 缓存节省.*20\.0% 的 Token 没有定价/u,
    );
    named(h.status(), "刷新").onPress!();
    expect(h.call("refresh").input).toEqual({ sessionID: "a", reason: "manual" });
    expect(h.calls.filter((c) => c.method === "usage")).toHaveLength(2);
    expect(text(h.status())).toMatch(/正在读取 OpenCode.*7 天.*\$8\.00/u);
    h.call("usage").fail("history unavailable");
    await settle();
    expect(text(h.status())).toContain("history unavailable");
    named(h.status(), "设置").onPress!();
    expect(h.close).toHaveBeenCalled();
    expect(h.openSettings).toHaveBeenCalledWith("quota");
    h.dispose();
  });
  it("drops earlier scope, range and route answers including late errors", async () => {
    const h = await loaded();
    keyed(h.status(), "range.pick").onChange!({ value: "30d" });
    const a = h.call("usage");
    expect(a.input).toEqual({ range: "30d" });
    keyed(h.status(), "scope.pick").onChange!({ value: "session" });
    const b = h.call("usage");
    expect(b.input).toEqual({ range: "session", sessionID: "a", subagents: false });
    keyed(h.status(), "scope.pick").onChange!({ value: "tree" });
    const c = h.call("usage");
    expect(c.input).toEqual({ range: "session", sessionID: "a" });
    c.reply({ report: REPORT });
    b.fail("stale");
    a.fail("stale");
    await settle();
    expect(text(h.status())).toMatch(/5\.00K 已处理 Token/u);
    expect(text(h.status())).not.toContain("stale");
    keyed(h.status(), "scope.pick").onChange!({ value: "all" });
    const oldCall = h.call("usage");
    h.route({ ...first, id: "b", directory: "/two" });
    const routed = h.call("usage");
    expect(routed.options).toMatchObject({ directory: "/two" });
    // A new route starts a fresh dialog, so its filters are back at the default range.
    expect(routed.input).toEqual({ range: "7d" });
    oldCall.reply({ report: REPORT });
    await settle();
    expect(text(h.status())).not.toContain("5.00K");
    h.commands.quota.run();
    expect(h.calls.filter((call) => call.method === "usage")).toHaveLength(6);
    h.dispose();
    const count = h.redraw.mock.calls.length;
    routed.reply({ report: REPORT });
    await settle();
    expect(h.redraw).toHaveBeenCalledTimes(count);
  });
  it("rejects invalid calendar dates, reversed ranges and missing sessions without issuing requests", async () => {
    const h = host(null);
    h.commands.usage.run();
    keyed(h.status(), "scope.pick").onChange!({ value: "session" });
    expect(text(h.status())).toContain("打开一个会话");
    keyed(h.status(), "scope.pick").onChange!({ value: "all" });
    for (const range of ["today", "24h", "7d", "30d", "90d", "all"]) {
      keyed(h.status(), "range.pick").onChange!({ value: range });
      expect(h.call("usage").input).toEqual({ range });
    }
    const last = h.call("usage");
    keyed(h.status(), "range.pick").onChange!({ value: "between" });
    const from = keyed(h.status(), "range.from").editor!,
      to = keyed(h.status(), "range.to").editor!;
    from.type("2026-02-29");
    to.type("2026-03-02");
    expect(keyed(h.status(), "range.from").invalid).toBe(true);
    from.type("2026-03-03");
    expect(text(h.status())).toContain("不得晚于第二个");
    expect(h.call("usage")).toBe(last);
    from.type("2026-03-01");
    const request = h.call("usage");
    expect(request.input).toEqual({ range: "between", from: "2026-03-01", to: "2026-03-02" });
    to.type("");
    request.reply({ report: REPORT });
    await settle();
    expect(text(h.status())).not.toContain("$8.00");
    expect(h.editors).toHaveLength(2);
    h.dispose();
  });
  it("stacks proportional daily series, selects exact day totals, and resizes the plot in both directions", async () => {
    const report = structuredClone(REPORT);
    report.models[1].days[0].date = "2026-10-25";
    const h = await loaded(report);
    const widths = [];
    for (const width of [1280, 640, 1280]) {
      h.strip({ ...props, width });
      const plot = keyed(h.status(), "plot");
      widths.push(plot.w);
      expect(Number(plot.w)).toBeLessThan(width - 64);
      const bar = keyed(plot, "day.2026-10-25");
      expect(bar.children?.map((n) => n.h)).toEqual([52.8, 52.8]);
      expect(bar.children![0].fill).not.toEqual(bar.children![1].fill);
      expect(bar.help).toMatch(/Anthropic \$2.*OpenAI \$2.*合计 \$4/u);
      bar.onPress!();
      expect(text(h.status())).toMatch(/10月 25.*10月 26.*10月 27.*2026-10-25.*合计 \$4/u);
    }
    expect(widths[0]).toEqual(widths[2]);
    // At 1280 the dialog splits (limits left, usage right), so its plot is narrower
    // than the stacked 640 layout's; what matters is that each width re-measures.
    expect(Number(widths[0])).not.toEqual(Number(widths[1]));
    h.dispose();
  });
  it("filters provider totals and opens a model's daily chart, token and cost bars, cache hit and per-million price", async () => {
    const h = await loaded();
    keyed(h.status(), "provider.pick").onChange!({ value: "openai" });
    expect(text(h.status())).toMatch(/总览.*API 估算 · 4 个会话.*\$2\.00.*234 请求数/u);
    expect(text(h.status())).not.toContain("缓存节省");
    named(h.status(), "服务商").onPress!();
    expect(keyed(h.status(), "breakdown.openai")).toBeDefined();
    named(h.status(), "按天").onPress!();
    expect(keyed(h.status(), "breakdown.2026-10-27")).toBeDefined();
    named(h.status(), "模型").onPress!();
    keyed(h.status(), "breakdown.openai\nsol").onPress!();
    expect(text(h.status())).toMatch(
      /返回.*sol.*\$666\.67.*缓存命中.*每日成本.*按类型列 Token.*按类型列成本/u,
    );
    named(h.status(), "返回").onPress!();
    expect(text(h.status())).toContain("明细");
    h.dispose();
  });
  it("keeps exact request counts without tokens, including a picked provider, and the one-day note", async () => {
    const h = await loaded({ ...REPORT, models: [], days: REPORT.days.slice(0, 1) });
    expect(text(h.status())).toMatch(/1,234 请求数.*图表需要至少两天的数据。/u);
    keyed(h.status(), "provider.pick").onChange!({ value: "openai" });
    expect(text(h.status())).toMatch(/234 请求数/u);
    h.dispose();
  });
  it("shows the empty state only without tokens or requests", async () => {
    const h = await loaded({ ...REPORT, models: [], totals: { ...REPORT.totals, requests: 0 } });
    expect(text(h.status())).toContain("该时间范围内未使用 Token。");
    h.dispose();
  });
  it("caps model rows at 40 and flags low cache hits", async () => {
    const models = Array.from({ length: 43 }, (_, index) => ({
      ...REPORT.models[0],
      modelID: "model-" + index,
      tokensByType: { ...REPORT.models[0].tokensByType, input: 400000 },
    }));
    const h = await loaded({ ...REPORT, models });
    expect(nodes(h.status()).filter((n) => n.key?.startsWith("breakdown."))).toHaveLength(40);
    expect(text(h.status())).toContain("⚠");
    h.dispose();
  });
  it("renders the on-screen session's stat and token cards", async () => {
    const h = await loaded();
    h.call("sessionStats").reply({
      stats: {
        prompts: 7,
        steps: 35,
        modelMs: 505_000,
        toolMs: 37_400,
        ttftMs: 3_900,
        tps: 64.2,
        tokens: {
          input: 176_648,
          cacheRead: 1_470_912,
          cacheWrite: 0,
          output: 20_526,
          total: 1_668_086,
        },
        cacheHitPct: 89,
      },
    });
    await settle();
    const body = text(h.status());
    expect(body).toContain("本会话统计");
    expect(body).toContain("7 轮 35 步");
    expect(body).toContain("模型用时");
    expect(body).toContain("8分25秒");
    expect(body).toContain("37.4秒");
    expect(body).toContain("3.9秒");
    expect(body).toContain("64 tok/s");
    expect(body).toContain("本会话 Token");
    expect(body).toContain("89%");
    expect(body).toContain("1,470,912");
    expect(body).toContain("1.67M tok");
    h.dispose();
  });
  it("hides the session cards when the session has no readable rows", async () => {
    const h = await loaded();
    h.call("sessionStats").reply({ stats: null });
    await settle();
    expect(text(h.status())).not.toContain("本会话统计");
    expect(text(h.status())).not.toContain("本会话 Token");
    h.dispose();
  });
});
