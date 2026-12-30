import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SECTIONS } from "../src/gui/settings-model.js";
import { clientSettings, defaultSettings, SETTINGS_SCHEMA } from "../src/settings/schema.js";
import { CHANGED_SINCE_REVIEW } from "../src/settings/shared.js";
import { quotaRow } from "./helpers/fake-answers.js";
import { answer, changed, first, host, keyed, named, nodes, settle } from "./helpers/rune-host.js";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});
const path = "/home/example/opencode-quota/settings.jsonc";
async function loaded(values: Record<string, unknown> = {}, file = path) {
  const h = host();
  const saved = clientSettings({
    settings: defaultSettings(),
    fromFile: Object.keys(values),
    issues: [],
  });
  Object.assign(saved.values, values);
  saved.custom.push({
    id: "sample",
    label: "Sample",
    enabled: false,
    fingerprint: "reviewed",
    request: { key: "SAMPLE_KEY", url: "http://example.test/quota", insecure: true },
  });
  const snapshot = answer("OpenAI");
  snapshot.settings = saved;
  snapshot.providers[0].rows.push(
    quotaRow("openai.short", { window: "five_hour", percentRemaining: 20 }),
  );
  h.calls[0].finish(snapshot);
  await settle();
  expect(h.page().text).toContain("正在加载设置");
  await settle();
  h.call("settingsSchema").reply({
    rules: JSON.parse(JSON.stringify(SETTINGS_SCHEMA)),
    path: file,
  });
  await settle();
  h.call("settings").reply(saved);
  await settle();
  h.call("status").reply({ text: "Local setup report" });
  h.call("noticeList").reply({ notices: [{ id: "test", message: "Current notice" }] });
  await settle();
  const control = (key: string) =>
    nodes(h.page()).find((node) => node.key === key) ??
    keyed(h.page(key.replace(/\.hex$/u, "")), key);
  const save = () => named(h.actions(), "保存").onPress!();
  const patch = () => h.call("saveSettings").input;
  return { ...h, saved, control, save, patch };
}

describe("Rune settings", () => {
  it("opens from the window's 设置 button, registers the server schema and reveals host search hits across all sections", async () => {
    const h = await loaded();
    h.title.run();
    expect(h.open).toHaveBeenCalledWith("quota");
    named(h.status(), "设置").onPress!();
    expect(h.close).toHaveBeenCalled();
    expect(h.openSettings).toHaveBeenCalledWith("quota");
    expect(h.settings.id).toBe("quota");
    // The host supplies the search target before looking for its row in the active inspector.
    for (const section of SECTIONS) {
      const rows = new Set(nodes(h.page("section." + section.id)).map((item) => item.id));
      expect(rows.has("section." + section.id)).toBe(true);
    }
    for (const entry of h.settings.entries) {
      const rows = new Set(nodes(h.page(entry.id)).map((item) => item.id));
      expect(typeof entry.keywords).toBe("string");
      expect(rows.has(entry.id), entry.id).toBe(true);
    }
    h.control("provider.opencode").onChange!({ checked: false });
    const key = "providers.opencode.monthlyLimitUsd";
    expect(nodes(h.page()).some((n) => n.id === key)).toBe(false);
    expect(keyed(h.page(key), key)).toBeDefined();
    h.dispose();
  });
  it("keeps unsaved edits and restores them only after a confirmed discard", async () => {
    const h = await loaded();
    h.control("collapsed.show").onChange!({ checked: false });
    expect(named(h.actions(), "1 项未保存的更改")).toBeDefined();
    named(h.actions(), "放弃").onPress!();
    named(h.actions(), "取消").onPress!();
    expect(named(h.actions(), "1 项未保存的更改")).toBeDefined();
    named(h.actions(), "放弃").onPress!();
    named(h.actions(), "放弃").onPress!();
    expect(named(h.actions(), "保存").disabled).toBe(true);
    h.dispose();
  });
  it("saves a places switch as its own patch", async () => {
    const h = await loaded();
    h.control("collapsed.show").onChange!({ checked: false });
    h.save();
    expect(h.patch()).toEqual({ patch: { collapsed: { show: false } } });
    h.dispose();
  });
  it("preserves an edit made during save, shows refusal and retries only the pending edit", async () => {
    const h = await loaded();
    h.control("words.percent").onChange!({ value: "used" });
    h.save();
    expect(h.patch()).toEqual({ patch: { words: { percent: "used" } } });
    h.control("words.percent").onChange!({ value: "left" });
    h.call("saveSettings").reply({ ok: true, issues: [] });
    await settle();
    h.call("settings").reply({
      ...h.saved,
      values: { ...h.saved.values, "words.percent": "used" },
    });
    await settle();
    expect(h.control("words.percent").value).toBe("left");
    expect(named(h.actions(), "1 项未保存的更改")).toBeDefined();
    h.save();
    expect(h.patch()).toEqual({ patch: { words: { percent: "left" } } });
    h.call("saveSettings").fail("write refused");
    await settle();
    expect(JSON.stringify(h.page())).toContain("write refused");
    expect(named(h.actions(), "保存").disabled).toBe(false);
    h.dispose();
  });
  it("retains invalid numbers and colors until corrected, then saves both in one patch", async () => {
    const h = await loaded();
    const budget = h.control("providers.opencode.monthlyLimitUsd").editor!;
    const color = h.control("colors.good.hex").editor!;
    const count = h.editors.length;
    budget.type("0");
    color.type("#abc");
    budget.blur();
    color.blur();
    expect(h.control("providers.opencode.monthlyLimitUsd")).toMatchObject({
      invalid: true,
      editor: budget,
    });
    expect(h.control("colors.good.hex").invalid).toBe(true);
    expect(budget.Text()).toBe("0");
    expect(color.Text()).toBe("#abc");
    expect(named(h.actions(), "保存").disabled).toBe(true);
    h.save();
    expect(h.calls.some((item) => item.method === "saveSettings")).toBe(false);
    budget.type("$40");
    color.type("#0044ff");
    expect(h.control("colors.good.hex").invalid).toBe(false);
    expect(budget.Text()).toBe("$40");
    expect(h.control("colors.good").value).toBe("#0044ff");
    expect(h.editors).toHaveLength(count);
    h.save();
    expect(h.patch()).toEqual({
      patch: { providers: { opencode: { monthlyLimitUsd: 40 } }, colors: { good: "#0044ff" } },
    });
    h.dispose();
    for (const editor of h.editors)
      expect(editor.Changed.size() + editor.Submitted.size() + editor.FocusChanged.size()).toBe(0);
  });
  it("keeps a focused editor and bounds editor subscriptions across snapshot revisions", async () => {
    const h = await loaded();
    const focused = h.control("colors.good.hex").editor!;
    focused.type("#123456");
    const count = h.editors.length;
    const subscriptions = () =>
      h.editors.reduce(
        (sum, editor) =>
          sum + editor.Changed.size() + editor.Submitted.size() + editor.FocusChanged.size(),
        0,
      );
    for (let revision = 2; revision <= 6; revision++) {
      const snapshot = answer("OpenAI", revision);
      snapshot.settings = h.saved;
      h.emit(changed, { snapshot }, { directory: "/one" });
      const page = h.page();
      expect(keyed(page, "colors.good.hex").editor).toBe(focused);
      expect(focused.Focused()).toBe(true);
      expect(focused.Text()).toBe("#123456");
      expect(h.editors.length).toBeLessThanOrEqual(count + 2);
      expect(subscriptions()).toBe(nodes(page).filter((node) => node.editor).length * 3);
    }
    h.dispose();
    expect(subscriptions()).toBe(0);
  });
  it("distinguishes inherited timeouts from explicit defaults and retains custom intervals", async () => {
    const h = await loaded({
      "providers.checking.minIntervalMs": 91000,
      "providers.checking.requestTimeoutMs": 7000,
    });
    const timeout = "providers.checking.requestTimeoutMs";
    expect(h.control(timeout).value).toBe("7000");
    expect(
      h.control("providers.checking.minIntervalMs").options?.some((o) => o.value === "91000"),
    ).toBe(true);
    h.control(timeout).onChange!({ value: "null" });
    expect(h.control(timeout).value).toBe("null");
    h.save();
    expect(h.patch()).toEqual({ patch: { providers: { checking: { requestTimeoutMs: null } } } });
    h.dispose();
    const fresh = await loaded();
    expect(fresh.control(timeout).value).toBe("null");
    fresh.control(timeout).onChange!({ value: "5000" });
    fresh.save();
    expect(fresh.patch()).toEqual({
      patch: { providers: { checking: { requestTimeoutMs: 5000 } } },
    });
    fresh.dispose();
  });
  it("saves Plugin immediately without committing other edits and downloads prices", async () => {
    const h = await loaded();
    h.control("words.detail").onChange!({ value: "detailed" });
    h.control("system.telemetry").onChange!({ checked: true });
    expect(h.patch()).toEqual({ patch: { system: { telemetry: true } } });
    h.call("saveSettings").reply({ ok: true, issues: [] });
    await settle();
    h.call("settings").reply({
      ...h.saved,
      values: { ...h.saved.values, "system.telemetry": true },
    });
    await settle();
    expect(h.control("system.telemetry").checked).toBe(true);
    named(h.page(), "刷新价格").onPress!();
    h.call("downloadPrices").reply({ ok: true, message: "Prices updated" });
    await settle();
    expect(JSON.stringify(h.page())).toContain("Prices updated");
    h.save();
    expect(h.patch()).toEqual({ patch: { words: { detail: "detailed" } } });
    h.dispose();
  });
  it("discloses the request and binds the switch to the reviewed definition", async () => {
    const h = await loaded();
    const description = nodes(h.page()).find((n) => n.id === "custom.sample")?.description;
    expect(description).toMatch(/SAMPLE_KEY.*http:\/\/example\.test\/quota.*未经加密/u);
    h.control("custom.sample").onChange!({ checked: true });
    const latest = { ...h.saved, custom: [{ ...h.saved.custom[0], fingerprint: "replacement" }] };
    h.emit(
      changed,
      { snapshot: { ...answer("OpenAI", 2), settings: latest } },
      { directory: "/one" },
    );
    h.save();
    expect(h.patch()).toEqual({
      patch: {},
      customEnabled: { sample: { enabled: true, fingerprint: "reviewed" } },
    });
    h.call("saveSettings").reply({
      ok: false,
      issues: [{ key: "providers.custom.sample", message: CHANGED_SINCE_REVIEW }],
    });
    await settle();
    h.call("settings").reply(latest);
    await settle();
    expect(h.control("custom.sample").checked).toBe(false);
    expect(JSON.stringify(h.page())).toContain("已更改");
    h.dispose();
  });
  it("applies a words preset and resets a section back to the saved settings", async () => {
    const h = await loaded();
    h.control("preset.words").onChange!({ value: "short" });
    h.save();
    expect(h.patch()).toMatchObject({
      patch: { words: { percent: "bare", reset: "compact" } },
    });
    h.dispose();
    const fresh = await loaded({ "words.percent": "bare" });
    fresh.control("preset.words").onChange!({ value: "normal" });
    keyed(fresh.page(), "reset.words").onPress!();
    fresh.save();
    expect(fresh.patch()).toEqual({ patch: { words: { percent: null } } });
    fresh.dispose();
  });
  it("copies validated paths and setup text, displays notices and uses the host's session panel", async () => {
    const h = await loaded();
    named(h.page(), "复制路径").onPress!();
    expect(h.copy).toHaveBeenCalledWith(path);
    named(h.page(), "复制").onPress!();
    expect(h.copy).toHaveBeenCalledWith("Local setup report");
    expect(JSON.stringify(h.page())).toContain("Current notice");
    h.control("opencode.panel").onChange!({ checked: false });
    expect(h.togglePanel).toHaveBeenCalledWith("quota");
    expect(
      nodes(h.page("opencode.theme")).find((n) => n.id === "opencode.theme")?.description,
    ).toContain("主题");
    h.dispose();
    const bad = await loaded({}, "./settings.jsonc");
    expect(JSON.stringify(bad.page())).not.toContain("复制路径");
    bad.dispose();
  });
  it("sends the provider and pricing controls through one typed patch", async () => {
    const h = await loaded();
    h.control("providers.opencode.monthlyLimitUsd").editor!.type("40");
    h.control("providers.pricing.source").onChange!({ value: "runtime" });
    h.control("providers.pricing.autoRefreshDays").editor!.type("3");
    h.control("providers.pricing.refreshConnectedProviders").onChange!({ checked: true });
    h.control("provider.deepseek").onChange!({ checked: false });
    h.save();
    expect(h.patch()).toEqual({
      patch: {
        providers: {
          opencode: { monthlyLimitUsd: 40 },
          pricing: { source: "runtime", autoRefreshDays: 3, refreshConnectedProviders: true },
          off: ["deepseek"],
        },
      },
    });
    h.dispose();
  });
  it("rejects an event from a superseded custom provider disclosure", async () => {
    const h = await loaded();
    const old = h.control("custom.sample");
    const saved = { ...h.saved, custom: [{ ...h.saved.custom[0], fingerprint: "updated" }] };
    h.emit(
      changed,
      { snapshot: { ...answer("OpenAI", 2), settings: saved } },
      { directory: "/one" },
    );
    old.onChange!({ checked: true });
    expect(h.control("custom.sample").checked).toBe(false);
    expect(named(h.actions(), "保存").disabled).toBe(true);
    h.dispose();
  });
  it("drops stale schema requests across routes and retries failures", async () => {
    const h = host();
    h.page();
    await settle();
    const old = h.call("settingsSchema");
    h.route({ ...first, id: "next", directory: "/two" });
    h.page();
    await settle();
    h.call("settingsSchema").fail("offline");
    await settle();
    old.reply({ rules: SETTINGS_SCHEMA, path });
    await settle();
    expect(JSON.stringify(h.page())).toContain("offline");
    expect(h.calls.some((c) => c.method === "settings")).toBe(false);
    named(h.page(), "重试").onPress!();
    expect(h.call("settingsSchema").options).toMatchObject({ directory: "/two" });
    h.dispose();
  });
});
