import { StyledText, fg } from "@opentui/core";
import { use as _$use } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import {
  Show,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  onCleanup,
} from "solid-js";
import { computeTurn } from "../shared/lib/core.js";
import { lineParts, lineText, sessionTotals, toTranscriptTail } from "../shared/lib/line.js";
import {
  CLIENT_VIEWS,
  DEFAULT_SETTINGS,
  PANEL_NAME,
  PANEL_VIEWS,
  parseArgs,
  sanitizeSettings,
} from "../shared/lib/panel-data.js";
import { costOf, priceTable } from "../shared/lib/pricing.js";
import { QUOTA_POLL_MS, quotaNameOf } from "../shared/lib/quota.js";
import {
  defaultSettingsEnvelope,
  defaultUsageSettings,
  mergeUsageSettings,
  resolveUsageSettings,
} from "../shared/lib/settings.js";
import { errorMessage as formatError } from "../shared/lib/text.js";
import { createDebugClient } from "./debug-client.js";
import { Panel } from "./panel.js";
import { fetchGoQuota } from "./quota-client.js";
import { usageApi } from "./rpc-client.js";
import { createSettingsSync } from "./settings-client.js";
import { TurnsSidebar } from "./sidebar.js";
import { openUsageInsightsSettings } from "./tui-settings.js";
/**
 * TUI side of the plugin. Two contributions:
 *
 * - `session.composer.top`: one telemetry line after every turn with the end
 *   time, the delta since the previous prompt, the provider and model that ran
 *   it, turn and session token totals, and cache warnings.
 * - `session.panel` + the `/usage-insights` slash command: the statistics
 *   panel over the database written by the server entry. Its `go` view reads
 *   the host's live OpenCode Go allowance; the sidebar carries the compact
 *   forecast.
 *
 * The line is computed from the host's transcript alone; the panel, the
 * sidebar history and the stored list estimate come from the server's usage
 * RPC. The TUI never opens SQLite, so it works the same against a local or a
 * remote server. When the RPC is unavailable, the line still works and the
 * panel explains itself.
 */
/**
 * Shortest interval between two panel rebuilds. A tool-call loop ends several
 * steps in a row, and each one used to rebuild every open view; the views read
 * the database, so the burst is coalesced into one rebuild.
 */
const REFRESH_THROTTLE_MS = 300;
// Test hook. The plugin loader reads the default export only; named exports
// are ignored.
export const __test = {
  line: undefined,
  lineText: undefined,
  open: undefined,
  state: undefined,
};
/**
 * 合并插件的 TUI 端挂载点：原 opencode-usage-insights 的独立插件入口改写为
 * 可由主插件（@gyt-lucas/opencode-usage）的 TUI setup 调用的挂载函数。
 * 注册三条界面贡献：composer 顶部行、统计面板、侧栏回合历史，以及
 * /usage-insights 与 /insights-settings 两个命令。返回清理函数。
 */
export function mountInsightsTui(ctx) {
  const [usageSettings, setUsageSettings] = createSignal(defaultUsageSettings());
  const [policy, setPolicy] = createSignal(defaultSettingsEnvelope().policy);
  const [settingsError, setSettingsError] = createSignal(undefined);
  // The first `get` is the boundary between the built-in defaults and the
  // server's value. Do not poll the Go endpoint or rebuild views against the
  // defaults while it is in flight.
  const [settingsLoaded, setSettingsLoaded] = createSignal(false);
  let firstSettings = true;
  let saving = false;
  const envelope = () => ({
    settings: usageSettings(),
    policy: policy(),
  });
  const sync = createSettingsSync({
    client: () => ctx.client,
    location: () => ctx.location,
    set: (next) => {
      setUsageSettings(next.settings);
      setPolicy(next.policy);
      setSettingsError(undefined);
      setSettingsLoaded(true);
      // The server formats the panel rows, so a label or field change is
      // only visible after the next read. The first load is not a change:
      // bumping there would throttle the first real write event.
      if (!firstSettings) bumpRefresh();
      firstSettings = false;
    },
    canApply: () => !saving,
    acceptEvent: (next) => {
      // Our own echo is already the local value.
      if (saving) return false;
      return JSON.stringify(next) !== JSON.stringify(envelope());
    },
    onLoadError: (message) => {
      setSettingsError(message);
      setSettingsLoaded(true);
      firstSettings = false;
    },
    onSaveError: (message) => {
      setSettingsError(message);
      ctx.ui.toast.show({
        message: `用量统计设置：${message}`,
        variant: "error",
      });
    },
  });
  sync.connect();
  const debug = createDebugClient(
    () => ctx.client,
    () => ctx.location,
  );
  let debugInfo;
  void debug.info().then((info) => {
    debugInfo = info;
  });
  const panelEnabled = () => usageSettings().enabled && usageSettings().panel;
  const pricing = () => usageSettings().pricing;
  const quotaEnabled = () => usageSettings().enabled && usageSettings().quota;
  // The Go poll waits for the first settings load, but the view itself is
  // always available: a stored `go` view must not fall back to `overview`.
  const quotaActive = () =>
    settingsLoaded() && quotaEnabled() && (usageSettings().sidebar || panelEnabled());
  const views = createMemo(() => (quotaEnabled() ? CLIENT_VIEWS : PANEL_VIEWS));
  const resolved = createMemo(() => resolveUsageSettings(usageSettings()));
  async function saveSettings(patch) {
    setUsageSettings((current) => mergeUsageSettings(current, patch));
    saving = true;
    try {
      await sync.update(patch);
      bumpRefresh();
    } finally {
      saving = false;
    }
  }
  async function resetSettings() {
    setUsageSettings(defaultUsageSettings());
    saving = true;
    try {
      await sync.reset();
      bumpRefresh();
    } finally {
      saving = false;
    }
  }
  const settingsState = {
    settings: usageSettings,
    policy,
    error: settingsError,
    refresh: () => sync.refresh(true),
    update: saveSettings,
    reset: resetSettings,
    debugInfo: () => debugInfo,
    clearDebug: () => debug.clear(),
  };
  function providerName() {
    try {
      const providers = ctx.data.location?.provider?.list(ctx.location);
      return providers?.find((provider) => provider.id === "opencode-go")?.name;
    } catch {
      return undefined;
    }
  }
  const quotaName = () => quotaNameOf(resolved().quotaName, providerName());
  const PRICE_TTL_MS = 5 * 60 * 1000;
  let priceCache;
  function errorMessage(cause) {
    return formatError(cause) || "用量限额请求失败";
  }
  /**
   * One quota resource for the sidebar and the panel. The host already
   * fetched the Go meters from the Console; this only reads the local
   * usage-limits endpoint. A missing endpoint or a signed-out workspace
   * degrades to an explanatory line, never to a failed plugin.
   */
  const [quotaState, setQuotaState] = createSignal(undefined);
  const [quotaLoading, setQuotaLoading] = createSignal(quotaActive());
  const [quotaError, setQuotaError] = createSignal(undefined);
  const [quotaTick, setQuotaTick] = createSignal(0);
  let quotaGeneration = 0;
  const refreshQuota = () => {
    if (quotaActive()) setQuotaTick((value) => value + 1);
  };
  createEffect(() => {
    if (!quotaActive()) return;
    quotaTick();
    const generation = ++quotaGeneration;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    setQuotaLoading(true);
    void fetchGoQuota(ctx.client, ctx.location, controller.signal)
      .then((result) => {
        if (generation !== quotaGeneration) return;
        setQuotaState(result);
        setQuotaError(undefined);
      })
      .catch((cause) => {
        if (generation !== quotaGeneration) return;
        setQuotaError(errorMessage(cause));
      })
      .finally(() => {
        if (generation === quotaGeneration) setQuotaLoading(false);
      });
  });
  createEffect(() => {
    if (!quotaActive()) return;
    const timer = setInterval(() => setQuotaTick((value) => value + 1), QUOTA_POLL_MS);
    onCleanup(() => clearInterval(timer));
  });
  const quotaResource = {
    state: quotaState,
    loading: quotaLoading,
    error: quotaError,
    refresh: refreshQuota,
  };
  /**
   * The catalog prices the live line prices steps with. The host publishes
   * the model list as a location collection, so a stale table is still
   * usable when the collection is temporarily unavailable.
   */
  function priceTableFor() {
    if (!pricing()) return undefined;
    const now = Date.now();
    if (priceCache !== undefined && now - priceCache.at < PRICE_TTL_MS) return priceCache.table;
    try {
      const models = ctx.data.location?.model?.list(ctx.location);
      if (models !== undefined && models.length > 0) {
        priceCache = {
          table: priceTable(models),
          at: now,
        };
        return priceCache.table;
      }
    } catch {
      // Fall through to the previous table.
    }
    return priceCache?.table;
  }
  function priceFor() {
    const table = priceTableFor();
    return table === undefined ? undefined : (ref, tokens) => costOf(table, ref, tokens);
  }
  // Panel state lives in the host's durable store, so the view, range, sort,
  // bucket and filters survive a restart and the command palette and the
  // panel keys mutate the same object.
  const [panelSettings, updatePanelSettings] = ctx.storage.store("panel", {
    initial: DEFAULT_SETTINGS,
  });
  const patchPanelSettings = (mutation) => {
    void updatePanelSettings(mutation);
  };
  // Bumped when a step or an execution ends: the panel and the sidebar read
  // the server database, which is not reactive by itself.
  const [refresh, setRefresh] = createSignal(0);
  const [listCosts, setListCosts] = createSignal({});
  const pendingListCost = new Set();
  const dirtyListCost = new Set();
  const api = usageApi(ctx.client, ctx.location);
  let refreshTimer;
  let lastRefresh = 0;
  /**
   * Ask the panel, the sidebar and the line to re-read the server, at most
   * once per throttle window. The first event after an idle stretch is
   * instant; the rest of a burst is folded into one trailing rebuild.
   */
  function bumpRefresh() {
    const now = Date.now();
    const wait = lastRefresh + REFRESH_THROTTLE_MS - now;
    if (wait <= 0) {
      lastRefresh = now;
      setRefresh((value) => value + 1);
      return;
    }
    if (refreshTimer !== undefined) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      lastRefresh = Date.now();
      setRefresh((value) => value + 1);
    }, wait);
    // A repaint is not a reason to keep the process alive.
    refreshTimer.unref?.();
  }
  /** The session's recorded list estimate, for the `sess` segment. */
  function listCostFor(sessionID) {
    if (!pricing()) return 0;
    return listCosts()[sessionID] ?? 0;
  }
  /**
   * Fetch the session's stored list estimate once per write event. The line
   * shows the host's charged total immediately and adds the estimate when
   * the RPC answers; a server that cannot answer degrades to charged money.
   */
  async function loadListCost(sessionID) {
    if (!pricing()) return;
    if (pendingListCost.has(sessionID)) {
      // A write landed while the previous read was in flight. Do not drop
      // it: repeat once the current request settles, or the line keeps an
      // estimate that is missing the newest step.
      dirtyListCost.add(sessionID);
      return;
    }
    pendingListCost.add(sessionID);
    try {
      const result = await api.sessionTotals({
        sessionID,
      });
      setListCosts((current) => {
        const next = {
          ...current,
          [sessionID]: result.listCost,
        };
        const keys = Object.keys(next);
        if (keys.length > 512) for (const key of keys.slice(0, keys.length - 512)) delete next[key];
        return next;
      });
    } catch {
      // The line degrades to the charged total.
    } finally {
      pendingListCost.delete(sessionID);
      if (dirtyListCost.delete(sessionID)) void loadListCost(sessionID);
    }
  }
  /**
   * True while the session is running a turn. The host publishes that state
   * from its execution events, so the line only appears when the turn is
   * over — not between the steps of a tool-call loop. A host without the
   * flag degrades to "idle", which is the old behaviour.
   */
  function sessionIdle(sessionID) {
    try {
      return ctx.data.session.status(sessionID) === "idle";
    } catch {
      return true;
    }
  }
  function lineFor(sessionID) {
    // A running turn has no final numbers yet: the line belongs to finished
    // work, so it stays hidden until the session goes idle again. The check
    // comes first on purpose: the host publishes the message list as a store,
    // so this function is recomputed on every streamed delta, and reading the
    // list there would be per-delta work for a line that is not shown.
    if (!sessionIdle(sessionID)) return undefined;
    // Track the shared write signal: a backfill, prune or wipe changes the session
    // estimate without changing the transcript, and the line must recompute.
    if (pricing()) refresh();
    const messages = ctx.data.session.message.list(sessionID);
    const info = ctx.data.session.get(sessionID);
    // The host supplies the charged session total; the plugin database supplies
    // the list estimate for the steps the host reported as $0.
    const session = info === undefined ? undefined : sessionTotals(info, listCostFor(sessionID));
    return computeTurn(toTranscriptTail(messages, 2, priceFor()), session);
  }
  function toneColor(tone) {
    if (tone === "warning") return ctx.theme.text.feedback.warning.base;
    if (tone === "muted") return ctx.theme.text.muted;
    return ctx.theme.text.base;
  }
  function Line(props) {
    const parts = createMemo(() => lineParts(lineFor(props.sessionID), resolved().format));
    createEffect(() => {
      const trackedSession = props.sessionID;
      void trackedSession;
      refresh();
      void loadListCost(props.sessionID);
    });
    return _$createComponent(Show, {
      get when() {
        return parts().length > 0;
      },
      children: () => {
        // The line is one text renderable whose content is *replaced* on every
        // update. In the current OpenTUI build the `content` prop stringifies a
        // StyledText, and a StyledText child is appended as chunks that are
        // never removed — the line grew one extra copy per reactive update.
        // Assigning the property replaces; a render effect runs before paint.
        let node;
        const element = (() => {
          var _el$ = _$createElement("text");
          _$use((target) => {
            node = target;
          }, _el$);
          return _el$;
        })();
        createRenderEffect(() => {
          const rendered = node;
          if (rendered === undefined) return;
          const current = parts();
          rendered.content =
            current.length === 0
              ? ""
              : new StyledText(current.map((part) => fg(toneColor(part.tone))(part.text)));
        });
        return element;
      },
    });
  }
  const disposeLine = ctx.ui.slot({
    append: "session.composer.top",
    render: (input) =>
      usageSettings().enabled
        ? _$createComponent(Line, {
            get sessionID() {
              return input.sessionID;
            },
          })
        : null,
  });
  const disposePanel = ctx.ui.slot({
    append: "session.panel",
    render: (input) =>
      input.name === PANEL_NAME && panelEnabled()
        ? _$createComponent(Panel, {
            input: input,
            ctx: ctx,
            deps: {
              refresh,
              bump: bumpRefresh,
            },
            settings: panelSettings,
            update: patchPanelSettings,
            get maintenance() {
              return policy().maintenance;
            },
            get views() {
              return views();
            },
            quota: quotaResource,
            get quotaName() {
              return quotaName();
            },
          })
        : null,
  });
  const disposeSidebar = ctx.ui.slot({
    append: "sidebar.content",
    render: (input) =>
      usageSettings().enabled && usageSettings().sidebar
        ? _$createComponent(TurnsSidebar, {
            get sessionID() {
              return input.sessionID;
            },
            ctx: ctx,
            deps: {
              refresh,
              limit: () => resolved().sidebarTurns,
            },
            quota: () => (quotaEnabled() ? quotaState() : undefined),
            get quotaName() {
              return quotaName();
            },
          })
        : null,
  });
  /**
   * `/usage-insights` toggles the panel. With no argument tokens it closes a
   * panel it opened, so the same command both shows and hides it and the user
   * never has to leave the session to get rid of it. Any argument — even an
   * unknown token, which `parseArgs` ignores — keeps the panel open.
   *
   * A slash command declared with `arguments: true` receives its raw input,
   * which still carries the `/usage-insights` (or `/insights`) token itself,
   * so the command tokens are dropped before deciding.
   */
  function open(input) {
    const parsed = parseArgs(input, views());
    if (parsed.view !== undefined || parsed.range !== undefined || parsed.dimension !== undefined) {
      patchPanelSettings((draft) => {
        if (parsed.view !== undefined) draft.view = parsed.view;
        if (parsed.range !== undefined) draft.range = parsed.range;
        if (parsed.dimension !== undefined) draft.dimension = parsed.dimension;
      });
    }
    const tokens = (input ?? "")
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token !== "" && !token.startsWith("/"));
    if (tokens.length === 0 && ctx.ui.panel.current()?.name === PANEL_NAME) {
      ctx.ui.panel.close();
      return true;
    }
    return ctx.ui.panel.open(PANEL_NAME);
  }
  ctx.keymap.layer(() => {
    // The explicit block body avoids a TypeScript TSX parser quirk: a
    // parenthesized object literal as an arrow body can be misread as arrow
    // parameters when a later `) =>` exists in the same file.
    //
    // `mode: "global"` is required: without it the layer is pinned to the
    // default `base` input mode, and the host only exposes a layer's palette
    // and slash commands while that mode is active — so `/usage-insights` was
    // invisible in the prompt completion and the command palette.
    return {
      mode: "global",
      commands: [
        {
          id: "usage-insights.stats",
          title: "用量统计",
          description: "打开用量统计面板",
          group: "用量统计",
          bind: false,
          palette: true,
          enabled: () => panelEnabled(),
          slash: {
            name: "usage-insights",
            aliases: ["insights"],
            arguments: true,
          },
          run: (input) => {
            if (!open(input)) {
              ctx.ui.toast.show({
                message: "请先打开一个会话，再运行 /usage-insights",
                variant: "warning",
              });
            }
          },
        },
        {
          id: "usage-insights.settings",
          title: "用量统计设置",
          description: "与 Desktop 共享的实时行、面板与额度设置",
          group: "用量统计",
          bind: false,
          palette: true,
          slash: {
            name: "insights-settings",
            aliases: ["usage-insights-settings"],
          },
          run: () => void openUsageInsightsSettings(ctx, settingsState),
        },
      ],
    };
  });
  const watchRecorded = () => {
    try {
      return api.onRecorded(() => bumpRefresh());
    } catch {
      // The server part may still be starting; the data events below remain
      // a safe fallback.
      return () => {};
    }
  };
  const disposeEvents = [
    // The server writes the panel rows and the session estimate; its RPC
    // event lands after the write, so the views re-read the committed data.
    watchRecorded(),
    // A finished step means the history views have one more row: let them
    // re-read the database.
    ctx.data.on("session.step.ended", () => bumpRefresh()),
    ctx.data.on("session.execution.succeeded", () => bumpRefresh()),
    ctx.data.on("session.execution.failed", () => bumpRefresh()),
    ctx.data.on("session.execution.interrupted", () => bumpRefresh()),
    ctx.data.on("session.compaction.ended", () => bumpRefresh()),
    // A price change invalidates the live line's table; the next line reads
    // the catalog again (and the TTL keeps it fresh even without this event).
    ctx.data.on("model.updated", () => {
      priceCache = undefined;
    }),
    // A restarted server gets a new client; reload the shared settings and
    // resubscribe to their event stream.
    ctx.data.on("server.connected", () => sync.connect()),
  ];
  __test.line = lineFor;
  __test.lineText = (sessionID) => {
    void loadListCost(sessionID);
    return lineText(lineParts(lineFor(sessionID), resolved().format));
  };
  __test.open = open;
  __test.state = () => {
    const current = sanitizeSettings(panelSettings, views());
    return {
      view: current.view,
      range: current.range,
    };
  };
  return () => {
    if (refreshTimer !== undefined) clearTimeout(refreshTimer);
    sync.stop();
    for (const dispose of disposeEvents) dispose();
    disposeLine();
    disposePanel();
    disposeSidebar();
  };
}
