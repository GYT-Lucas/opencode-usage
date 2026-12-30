import type { GuiQuota } from "../client/gui-bridge.js";
import { rpcErrorMessage } from "../client/quota-client.js";
import type { SessionStats } from "../core/session-stats.js";
import type { UsageReport } from "../core/usage.js";
import { en, t } from "../gui/i18n.js";
import { limitProviders } from "../gui/limits-model.js";
import {
  usageProviders,
  usageQuery,
  WINDOW_RANGES,
  type UsageChoice,
  type UsageScope,
  type UsageMode,
  type WindowRange,
} from "../gui/usage-model.js";
import { formatCount } from "../view/format.js";
import type { Editors } from "./controls.js";
import type { RuneColor, RuneNode, RuneServices } from "./host-types.js";
import { limits } from "./limits.js";
import type { Scope } from "./rpc-transport.js";
import type { Screen } from "./surfaces.js";
import { body, ink, ui } from "./theme.js";
import { usage, card, type Detail } from "./usage.js";

type Answer = { report: UsageReport; label: string };
type Request =
  | { state: "idle" | "invalid" }
  | { state: "loading"; previous?: Answer }
  | { state: "error"; message: string }
  | { state: "ready"; answer: Answer };
/**
 * One merged window: the limits block renders from the snapshot, while the usage block below it
 * shows cost and tokens from one report, with a mode pick for the chart and breakdown.
 */
type Dialog = {
  request: Request;
  mode: UsageMode;
  detail: Detail;
  /** Right column's third block: the by-type pair (default) or the breakdown list. */
  slice: "types" | "breakdown";
  /** The on-screen session's stats; `stats` absent after a failed or empty pull. */
  session?: { stats?: SessionStats };
};
function visible(request: Request) {
  if (request.state === "ready") return request.answer;
  if (request.state === "loading") return request.previous;
}
function question(choice: UsageChoice) {
  if (choice.scope !== "all") return t("scope." + choice.scope);
  return choice.range === "between" ? choice.from + " – " + choice.to : t("range." + choice.range);
}

export function createDialog(
  quota: GuiQuota,
  scope: Scope,
  editors: Editors,
  active: () => boolean,
  invalidate: () => void,
  settings: () => void,
) {
  let dialog: Dialog = {
    request: { state: "idle" },
    mode: "cost",
    detail: { state: "summary", by: "model" },
    slice: "types",
  };
  let asked = 0;
  let statsAsked = 0;
  let statsInFlight = false;
  let provider: string | undefined;
  let limitProvider: string | undefined;
  const choice: UsageChoice = {
    scope: "all",
    sessionID: scope.sessionID,
    range: "7d",
    from: "",
    to: "",
  };
  function update() {
    if (active()) invalidate();
  }
  /** Pulls the on-screen session's stats; a failure hides the session cards silently. */
  function pullStats() {
    const sessionID = scope.sessionID;
    // One request at a time: a reply slower than the poll must not stack calls that all come
    // back stale; the card then updates at the RPC's own pace instead of the poll's.
    if (!sessionID || statsInFlight) return;
    statsInFlight = true;
    const id = ++statsAsked;
    quota.sessionStats(sessionID, scope.directory).then(
      (stats) => {
        statsInFlight = false;
        if (id !== statsAsked || !active()) return;
        dialog.session = { stats: stats ?? undefined };
        update();
      },
      () => {
        statsInFlight = false;
        if (id !== statsAsked || !active()) return;
        dialog.session = {};
        update();
      },
    );
  }
  /** Asks the usage report again; `reset` also drops the day pick and the model detail. */
  function ask(reset = true) {
    if (!active()) return;
    pullStats();
    const id = ++asked;
    const previous = visible(dialog.request);
    const detail: Detail = !reset ? dialog.detail : { state: "summary", by: "model" };
    const query = usageQuery(choice);
    const next: Dialog = {
      request: { state: "idle" },
      mode: dialog.mode,
      detail,
      slice: dialog.slice,
    };
    dialog = next;
    if (!query) {
      next.request = { state: "invalid" };
      update();
      return;
    }
    const label = question(choice);
    next.request = { state: "loading", previous };
    update();
    void quota.usage(query, scope.directory).then(
      (report) => {
        if (id !== asked || !active()) return;
        next.request = { state: "ready", answer: { report, label } };
        update();
      },
      (error) => {
        if (id !== asked || !active()) return;
        next.request = {
          state: "error",
          message: t("usage.error", { message: rpcErrorMessage(error) }),
        };
        update();
      },
    );
  }
  /** The usage block has something to restore after a reconnect: it was asked at least once. */
  function showedUsage() {
    return dialog.request.state !== "idle";
  }
  function pickProvider(value: string | undefined) {
    provider = value;
    dialog.detail = { state: "summary", by: "model" };
    update();
  }
  /** One provider picker as a compact select; "all" stands for no pick. */
  function providerSelect(
    key: string,
    options: [string, string][],
    pick: string | undefined,
    set: (next?: string) => void,
  ) {
    return ui.select({
      key,
      label: t("provider.filter"),
      maxW: 200,
      value: pick ?? "all",
      options: [
        { value: "all", label: t("provider.all") },
        ...options.map(([id, name]) => ({ value: id, label: name })),
      ],
      onChange: (event) => set(event.value === "all" ? undefined : event.value),
    });
  }
  /** The usage filters as one toolbar row; the custom range's two fields follow when picked. */
  function filters(
    providerOptions: [string, string][],
    providerPicked: string | undefined,
    invalid: boolean,
  ) {
    function change(patch: Partial<UsageChoice>) {
      if (!active()) return;
      Object.assign(choice, patch);
      ask();
    }
    const nodes: RuneNode[] = [
      ui.row({ gap: 8, wrap: true, align: "center" }, [
        ui.select({
          key: "scope.pick",
          label: t("usage.filter.scope"),
          maxW: 200,
          value: choice.scope,
          options: (["all", "session", "tree"] as const).map((scope) => ({
            value: scope,
            label: t("scope." + scope),
          })),
          onChange: (event) => {
            if (choice.scope !== event.value) change({ scope: event.value as UsageScope });
          },
        }),
        ui.select({
          key: "range.pick",
          label: t("usage.filter.range"),
          maxW: 170,
          value: choice.range,
          options: WINDOW_RANGES.map((range) => ({ value: range, label: t("range." + range) })),
          onChange: (event) => {
            if (choice.range !== event.value) change({ range: event.value as WindowRange });
          },
        }),
        ...(providerOptions.length > 1
          ? [providerSelect("provider.pick", providerOptions, providerPicked, pickProvider)]
          : []),
      ]),
    ];
    if (choice.scope === "all" && choice.range === "between")
      nodes.push(
        ui.row(
          { gap: 6, wrap: true, align: "center" },
          (["from", "to"] as const).flatMap((key) => [
            ui.text(t("range." + key), body),
            editors.field(
              "range." + key,
              t("range." + key),
              choice[key],
              (text) => {
                if (choice[key] !== text && choice.scope === "all" && choice.range === "between")
                  change({ [key]: text });
              },
              invalid,
              "YYYY-MM-DD",
            ),
          ]),
        ),
      );
    return nodes;
  }
  const section = (text: string, color: RuneColor) =>
    ui.text(text, { size: 14, weight: "semibold", color });
  function usageNodes(width: number): RuneNode[] {
    const { request, mode, detail } = dialog;
    const answer = visible(request);
    const providerList = answer ? usageProviders(answer.report) : [];
    const picked = providerList.some(([id]) => id === provider) ? provider : undefined;
    const nodes = filters(providerList, picked, request.state === "invalid");
    if (request.state === "invalid" || request.state === "error") {
      const error =
        request.state === "error"
          ? request.message
          : t(choice.scope === "all" ? "range.badDates" : "scope.needsSession");
      nodes.push(ui.text(error, { ...body, color: "status-danger-strong", wrap: true }));
    }
    const answerVisible = visible(request);
    if (request.state === "loading")
      nodes.push(
        ui.text(t("usage.loading") + (answerVisible ? " · " + answerVisible.label : ""), {
          ...body,
          color: "text-weak",
        }),
      );
    if (answer)
      nodes.push(
        ...usage({
          report: answer.report,
          mode,
          provider: picked,
          width: width - 32,
          slice: dialog.slice,
          detail,
          show(next) {
            dialog.detail = next;
            update();
          },
        }),
      );
    return nodes;
  }
  const muted = { ...body, color: "text-weak" };
  /** Tiny line-art icons like Rune's native session panel: a clock and a token stack. */
  const miniIcon = (kind: "clock" | "stack"): RuneNode => {
    const c = "text-strong";
    if (kind === "clock")
      return ui.box({ w: 14, h: 14, radius: 7, outline: c, outlineWidth: 1.2 }, [
        ui.box({ w: 1.4, h: 4.4, radius: 0.7, pin: { left: 6.3, top: 2.3 }, fill: c }),
        ui.box({ w: 3.4, h: 1.4, radius: 0.7, pin: { left: 6.3, top: 6.3 }, fill: c }),
      ]);
    return ui.col({ w: 14, h: 14, align: "center", gap: 1.8 }, [
      ui.box({ w: 14, h: 3.4, radius: 1.7, fill: c }),
      ui.box({ w: 14, h: 3.4, radius: 1.7, fill: c }),
      ui.box({ w: 9.6, h: 3.4, radius: 1.7, fill: c }),
    ]);
  };
  /** Seconds like the reference panel: "8分25秒" for a minute and up, "3.9秒" below. */
  function secsText(ms: number): string {
    if (ms >= 3_600_000) {
      const hours = Math.floor(ms / 3_600_000);
      const minutes = Math.round((ms % 3_600_000) / 60_000);
      return minutes ? `${hours}时${minutes}分` : `${hours}时`;
    }
    if (ms >= 60_000) {
      const minutes = Math.floor(ms / 60_000);
      const seconds = Math.round((ms % 60_000) / 1000);
      return seconds ? `${minutes}分${seconds}秒` : `${minutes}分`;
    }
    return `${(ms / 1000).toFixed(1)}秒`;
  }
  const sessionRow = (label: string, value: string) =>
    ui.row({ w: "full", align: "center", gap: 6 }, [
      ui.text(label, { ...muted, size: 11.5 }),
      ui.box({ grow: 1 }),
      ui.text(value, { ...body, size: 11.5, tabular: true }),
    ]);
  /** The on-screen session's two cards; hidden without stats (no session, DB, or rows). */
  function sessionCards(): RuneNode[] {
    const stats = dialog.session?.stats;
    if (!stats) return [];
    const statRows: [string, string][] = [
      [t("session.modelTime"), secsText(stats.modelMs)],
      [t("session.toolTime"), secsText(stats.toolMs)],
      ...(stats.ttftMs !== undefined
        ? [[t("session.ttft"), secsText(stats.ttftMs)] as [string, string]]
        : []),
      ...(stats.tps !== undefined
        ? [[t("session.tps"), `${Math.round(stats.tps)} tok/s`] as [string, string]]
        : []),
    ];
    const tokenRows: [string, string][] = [
      ...(stats.cacheHitPct !== undefined
        ? [[t("session.cacheHit"), `${stats.cacheHitPct}%`] as [string, string]]
        : []),
      [t("session.input"), formatCount(stats.tokens.input)],
      [t("session.cacheRead"), formatCount(stats.tokens.cacheRead)],
      [t("session.output"), formatCount(stats.tokens.output)],
    ];
    /** One shared card holds both sections: a sub-header per section, a thin rule between. */
    const subHeader = (icon: RuneNode, title: string, note: string) =>
      ui.row({ w: "full", align: "center", gap: 6, wrap: true }, [
        icon,
        ui.text(title, { size: 13, weight: "semibold" }),
        ui.box({ grow: 1 }),
        ui.text(note, { ...muted, size: 11.5 }),
      ]);
    const rule =
      ui.divider?.({ w: "full", color: "border-weak" }) ??
      ui.box({ w: "full", h: 1, fill: "border-weak" });
    return [
      ui.col(card, [
        subHeader(
          miniIcon("clock"),
          t("session.stats"),
          t("session.roundsSteps", { prompts: stats.prompts, steps: stats.steps }),
        ),
        ...statRows.map(([label, value]) => sessionRow(label, value)),
        rule,
        ui.row({ w: "full", align: "center", gap: 6 }, [
          ui.text(t("session.tokens"), { size: 12.5, weight: "semibold" }),
          ui.box({ grow: 1 }),
          ui.text(`${formatCount(stats.tokens.total)} tok`, { ...muted, size: 11.5 }),
        ]),
        ...tokenRows.map(([label, value]) => sessionRow(label, value)),
      ]),
    ];
  }
  function content(screen: Screen, width: number, i18n: RuneServices["I18n"]): RuneNode[] {
    const title = ink(screen.settings, "title");
    const divider =
      ui.divider?.({ w: "full", color: "border-weak" }) ??
      ui.box({ w: "full", h: 1, fill: "border-weak" });
    const list = screen.snapshot ? limitProviders(screen.snapshot) : [];
    const pick = list.some(([id]) => id === limitProvider) ? limitProvider : undefined;
    // Each section takes a room width and scales its own blocks to it.
    const limitsBlock = (room: number): RuneNode[] => [
      // The current-session card leads: its stats and tokens ARE the session's numbers.
      ...sessionCards(),
      ui.row({ w: "full", align: "center", gap: 8, wrap: true }, [
        section(t("view.limits"), title),
        ui.box({ grow: 1 }),
        ...(list.length > 1
          ? [
              providerSelect("provider.limits", list, pick, (value) => {
                limitProvider = value;
                update();
              }),
            ]
          : []),
      ]),
      ...limits(screen, room, i18n, pick),
    ];
    const usageBlock = (room: number): RuneNode[] => [
      ui.row({ align: "center", gap: 8, wrap: true }, [
        section(t("view.usage"), title),
        ui.box({ grow: 1 }),
        ui.pill({
          key: "slice.types",
          text: t("usage.slice.types"),
          pressed: dialog.slice === "types",
          onPress: () => {
            if (dialog.slice !== "types") {
              dialog.slice = "types";
              update();
            }
          },
        }),
        ui.pill({
          key: "slice.breakdown",
          text: t("usage.slice.breakdown"),
          pressed: dialog.slice === "breakdown",
          onPress: () => {
            if (dialog.slice !== "breakdown") {
              dialog.slice = "breakdown";
              update();
            }
          },
        }),
      ]),
      ...usageNodes(room),
    ];
    // Wide dialogs: live limits stay in a left column, history usage fills the rest.
    // Desktop clamps this dialog's content to 880, so the split starts well below that.
    const inner = width - 32;
    if (inner >= 760) {
      const left = 360;
      const right = inner - left - 12;
      return [
        ui.row({ w: "full", gap: 12, align: "start" }, [
          ui.col({ w: left, gap: 8, shrink: false }, limitsBlock(left + 32)),
          ui.col({ w: right, gap: 8, minW: 0 }, usageBlock(right + 32)),
        ]),
      ];
    }
    return [...limitsBlock(width), divider, ...usageBlock(width)];
  }
  return {
    ask,
    /** Re-pulls the session cards; the host calls this on its per-second session poll. */
    refreshStats: pullStats,
    showedUsage,
    version: () => editors.version(),
    render(screen: Screen, width: number, i18n: RuneServices["I18n"]) {
      const loading = dialog.request.state === "loading";
      const header = ui.row({ w: "full", gap: 6, wrap: true, align: "center" }, [
        ui.text(en["window.title"], {
          size: 16,
          weight: "semibold",
          grow: 1,
          color: ink(screen.settings, "title"),
        }),
        ui.button({
          text: "刷新",
          size: "small",
          variant: "neutral",
          loading: screen.activity === "refreshing" || loading,
          onPress: () => {
            screen.refresh();
            ask(false);
          },
        }),
        ui.button({
          text: "设置",
          size: "small",
          variant: "ghost",
          onPress: settings,
        }),
      ]);
      return ui.col({ w: "full", h: "full", gap: 8, pad: 12 }, [
        header,
        ui.col(
          { w: "full", grow: 1, shrink: true, minH: 0, scrollY: true, gap: 8 },
          content(screen, width, i18n),
        ),
      ]);
    },
  };
}
export type QuotaDialog = ReturnType<typeof createDialog>;
