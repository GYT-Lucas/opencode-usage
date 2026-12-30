import { describe, expect, it } from "vite-plus/test";
import type { QuotaSnapshot } from "../src/core/types.js";
import { displayOf, limitCards } from "../src/gui/limits-model.js";
import { providerSnapshot, quotaRow } from "./helpers/fake-answers.js";

describe("remaining passthrough", () => {
  it("keeps remaining on card rows", () => {
    const snapshot = {
      version: 6,
      serverId: "initial",
      revision: 1,
      generatedAtMs: Date.now(),
      providers: [
        providerSnapshot("zhipu", "Zhipu", [
          quotaRow("zhipu.five_hour", {
            label: "5h",
            window: "five_hour",
            percentRemaining: 100,
            remaining: { decimal: "27891", unit: { kind: "count", unit: "unit" } },
          }),
          quotaRow("zhipu.week", {
            label: "Weekly",
            window: "week",
            percentRemaining: 63,
            remaining: { decimal: "88526", unit: { kind: "count", unit: "unit" } },
          }),
        ]),
      ],
      settings: { values: {}, fromFile: [], custom: [], providers: [] },
      sessionTokens: { input: 0, cachedInput: 0, output: 0 },
      currentModelProviderIds: ["zhipu"],
      resetNotices: [],
    } as unknown as QuotaSnapshot;
    const display = displayOf(snapshot, undefined);
    const cards = limitCards(snapshot, display, Date.now());
    for (const card of cards)
      for (const row of card.rows)
        console.log(
          "OUT:",
          card.name,
          "|",
          row.name,
          "| value:",
          row.value,
          "| remaining:",
          (row as Record<string, unknown>).remaining ?? "无",
        );
    expect(cards[0]?.rows[0]?.remaining).toBe("27,891");
  });
});
