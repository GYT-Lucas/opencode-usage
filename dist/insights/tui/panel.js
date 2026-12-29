/** @jsxImportSource @opentui/solid */
import { TextAttributes } from "@opentui/core";
import { memo as _$memo } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import {
  For,
  Show,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  onCleanup,
} from "solid-js";
import { fixedContextLines, fixedContextRowDetailLines } from "../shared/lib/fixed-context.js";
import { clampPanelWidth } from "../shared/lib/limits.js";
import {
  DIMENSIONS,
  GRANULARITIES,
  RANGE_KEYS,
  defaultSort,
  filterSummary,
  formatCount,
  goQuotaLines,
  helpLines,
  keysFor,
  nextIn,
  nextSort,
  rangeLabel,
  sanitizeSettings,
  viewBar,
} from "../shared/lib/panel-data.js";
import { QUOTA_VIEW } from "../shared/lib/quota.js";
import { errorMessage } from "../shared/lib/text.js";
import { createFixedContextClient } from "./fixed-context-client.js";
import { usageApi } from "./rpc-client.js";
import { TuiPanelLine } from "./tui-line.js";
export function Panel(props) {
  const [anchor, setAnchor] = createSignal(undefined);
  const [detail, setDetail] = createSignal(undefined);
  const [help, setHelp] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  // Set when a vacuum could not take the write lock: the recorder is mid-write.
  const [busy, setBusy] = createSignal(false);
  const [lines, setLines] = createSignal([]);
  const [database, setDatabase] = createSignal(undefined);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal(undefined);
  const [fixedContext, setFixedContext] = createSignal({
    measurements: [],
    loading: false,
    unavailable: false,
  });
  const [, setFixedContextSession] = createSignal(undefined);
  const [contextGrowth, setContextGrowth] = createSignal([]);
  const [contextGrowthTruncated, setContextGrowthTruncated] = createSignal(false);
  const [fixedContextSteps, setFixedContextSteps] = createSignal(0);
  const [fixedContextRefresh, setFixedContextRefresh] = createSignal(0);
  const [fixedContextDetailKey, setFixedContextDetailKey] = createSignal(undefined);
  let generation = 0;
  let fixedContextGeneration = 0;
  let fixedContextAbort;
  let lastFixedContextKey = "";
  let lastFixedContextScope = "";
  let scroller;
  onCleanup(() => fixedContextAbort?.abort());
  // The RPC schema rejects a width over the server's formatting budget. A
  // full-screen panel on a very wide terminal can exceed it, so clamp on the
  // client instead of relying on the service clamp, which runs after the
  // schema has already rejected the request.
  const width = () => clampPanelWidth(Math.max(60, props.input.width - 4));
  const view = () => sanitizeSettings(props.settings, props.views).view;
  const settings = () => sanitizeSettings(props.settings, props.views);
  const api = () => usageApi(props.ctx.client, props.ctx.location);
  const fixedContextClient = createFixedContextClient(props.ctx.client);
  function runFixedContext(samples, sessionSample, clear) {
    const current = ++fixedContextGeneration;
    fixedContextAbort?.abort();
    const controller = new AbortController();
    fixedContextAbort = controller;
    setFixedContext((previous) => ({
      measurements: clear ? [] : previous.measurements,
      ...(clear
        ? {}
        : previous.sessionMeasurement !== undefined
          ? {
              sessionMeasurement: previous.sessionMeasurement,
            }
          : {}),
      loading: true,
      unavailable: false,
      error: undefined,
    }));
    void fixedContextClient.measure(samples, sessionSample, controller.signal).then((result) => {
      if (current !== fixedContextGeneration) return;
      setFixedContext({
        measurements: result.measurements,
        ...(result.sessionMeasurement !== undefined
          ? {
              sessionMeasurement: result.sessionMeasurement,
            }
          : {}),
        loading: false,
        unavailable: result.unavailable,
        error: result.error,
      });
    });
  }
  function maybeMeasureFixedContext(samples, input, explicitSession) {
    if (input.settings.view !== "tokens" || input.detail !== undefined || samples === undefined)
      return;
    const sessionSample =
      explicitSession ??
      (input.sessionID !== ""
        ? {
            agent: "(session)",
            directory: samples[0]?.directory ?? "",
            sessionID: input.sessionID,
            steps: 0,
          }
        : undefined);
    const scope = `${JSON.stringify(samples)}|${JSON.stringify(sessionSample ?? null)}|${input.settings.range}|${input.sessionID}`;
    const key = `${scope}|${fixedContextRefresh()}`;
    if (key === lastFixedContextKey) return;
    const clear = scope !== lastFixedContextScope;
    lastFixedContextScope = scope;
    lastFixedContextKey = key;
    runFixedContext(samples, sessionSample, clear);
  }
  const rowKey = (row) =>
    `${row.kind}:${row.value}${row.variant !== undefined ? `#${row.variant}` : ""}`;
  /**
   * What the file holds. Reading it stats the file and counts rows in every
   * table, so only the `db` view (and the prune confirmation) asks for it: the
   * other views must not pay for it on every rebuild.
   */
  const request = createMemo(() => {
    tick();
    props.deps.refresh?.();
    if (help() || view() === QUOTA_VIEW) return undefined;
    const current = settings();
    return {
      sessionID: props.input.sessionID,
      settings: current,
      ...(detail() !== undefined
        ? {
            detail: detail(),
          }
        : {}),
      width: width(),
      busy: busy(),
    };
  });
  createEffect(() => {
    const input = request();
    const current = ++generation;
    if (input === undefined) {
      setLines(view() === QUOTA_VIEW ? [] : helpLines(width()));
      setDatabase(undefined);
      setError(undefined);
      setLoading(false);
      return;
    }
    setLoading(true);
    void api()
      .panel(input)
      .then((result) => {
        if (current !== generation) return;
        setLines(result.lines);
        setDatabase(result.database);
        setFixedContextSteps(result.fixedContextSteps ?? 0);
        setFixedContextSession(result.fixedContextSession);
        setContextGrowth(result.contextGrowth ?? []);
        setContextGrowthTruncated(result.contextGrowthTruncated === true);
        setError(undefined);
        maybeMeasureFixedContext(
          result.fixedContext,
          input,
          result.fixedContextSession ?? undefined,
        );
      })
      .catch((cause) => {
        if (current !== generation) return;
        setError(errorMessage(cause));
        if (lines().length === 0) setLines([]);
      })
      .finally(() => {
        if (current === generation) setLoading(false);
      });
  });
  createEffect(() => {
    if (view() !== "tokens") setFixedContextDetailKey(undefined);
  });
  const content = createMemo(() => {
    if (help()) return helpLines(width());
    if (view() === QUOTA_VIEW) {
      return goQuotaLines(props.quota.state(), {
        now: Date.now(),
        width: width(),
        loading: props.quota.loading(),
        error: props.quota.error(),
        name: props.quotaName,
      });
    }
    if (error() !== undefined && lines().length === 0) {
      return [
        {
          text: `用量服务不可用：${error()}`,
          tone: "warning",
        },
      ];
    }
    const visible = (line) =>
      props.maintenance !== false ||
      (line.row?.kind !== "prune" &&
        line.row?.kind !== "wipe" &&
        line.row?.kind !== "backfill" &&
        line.row?.kind !== "vacuum" &&
        line.row?.kind !== "backfillHost");
    const currentFixedContext = fixedContext();
    if (view() === "tokens" && fixedContextDetailKey() !== undefined) {
      return [
        ...fixedContextRowDetailLines(
          {
            measurements: currentFixedContext.measurements,
            ...(currentFixedContext.sessionMeasurement !== undefined
              ? {
                  sessionMeasurement: currentFixedContext.sessionMeasurement,
                }
              : {}),
            totalSteps: fixedContextSteps(),
            loading: currentFixedContext.loading,
            unavailable: currentFixedContext.unavailable,
            error: currentFixedContext.error,
            growth: contextGrowth(),
            growthTruncated: contextGrowthTruncated(),
          },
          fixedContextDetailKey(),
          width(),
        ),
        {
          text: "",
          tone: "muted",
        },
        {
          text: "退格返回 · 顶栏显示来源",
          tone: "muted",
          hint: true,
        },
      ];
    }
    const shown = lines().filter(visible);
    if (!shown.some((line) => line.slot === "fixedContext")) return shown;
    const replacement = fixedContextLines(
      {
        measurements: currentFixedContext.measurements,
        ...(currentFixedContext.sessionMeasurement !== undefined
          ? {
              sessionMeasurement: currentFixedContext.sessionMeasurement,
            }
          : {}),
        totalSteps: fixedContextSteps(),
        loading: currentFixedContext.loading,
        unavailable: currentFixedContext.unavailable,
        error: currentFixedContext.error,
        growth: contextGrowth(),
        growthTruncated: contextGrowthTruncated(),
      },
      width(),
    );
    return shown.flatMap((line) =>
      line.slot === "fixedContext" ? replacement : line.slot === "contextGrowth" ? [] : [line],
    );
  });
  const header = createMemo(() => {
    const current = settings();
    const rawFilters = filterSummary(current);
    const filters =
      current.view === "tokens"
        ? rawFilters === undefined
          ? undefined
          : "此视图不应用筛选"
        : rawFilters;
    const where =
      detail() !== undefined || fixedContextDetailKey() !== undefined
        ? " · 退格返回"
        : current.view === QUOTA_VIEW
          ? ""
          : filters === undefined
            ? ""
            : ` · ${filters}`;
    return [
      {
        text: `用量统计 · ${current.view === QUOTA_VIEW ? `${props.quotaName} · 实时` : rangeLabel(current.range)}${where}`,
        tone: "accent",
      },
      viewBar(current.view, width(), props.views),
      {
        text: "",
        tone: "muted",
      },
    ];
  });
  const selectable = createMemo(() => {
    const list = [];
    const lines = content();
    for (let index = 0; index < lines.length; index += 1) {
      const row = lines[index].row;
      if (row !== undefined)
        list.push({
          key: rowKey(row),
          index,
          row,
        });
    }
    return list;
  });
  const cursor = createMemo(() => {
    const list = selectable();
    if (list.length === 0) return -1;
    const key = anchor();
    const found = key === undefined ? -1 : list.findIndex((entry) => entry.key === key);
    return found === -1 ? 0 : found;
  });
  createRenderEffect(() => {
    const list = selectable();
    const index = cursor();
    if (index < 0) return;
    const entry = list[index];
    if (entry === undefined) return;
    scroller?.scrollChildIntoView?.(`line-${entry.index}`);
  });
  function move(delta) {
    const list = selectable();
    if (list.length === 0) return;
    const next = Math.min(list.length - 1, Math.max(0, cursor() + delta));
    setAnchor(list[next].key);
  }
  function moveEdge(toEnd) {
    const list = selectable();
    if (list.length === 0) return;
    setAnchor(list[toEnd ? list.length - 1 : 0].key);
  }
  function drill() {
    const entry = selectable()[cursor()];
    if (entry === undefined) return;
    if (entry.row.kind === "fixedContextRow") {
      setFixedContextDetailKey(entry.row.value);
      setAnchor(undefined);
      return;
    }
    if (entry.row.kind === "backfill") {
      void backfillEstimates();
      return;
    }
    if (entry.row.kind === "vacuum") {
      void compact();
      return;
    }
    if (entry.row.kind === "prune") {
      void prune(Number.parseInt(entry.row.value, 10));
      return;
    }
    if (entry.row.kind === "wipe") {
      void wipe();
      return;
    }
    if (entry.row.kind === "backfillHost") {
      void backfillHost();
      return;
    }
    setDetail(entry.row);
    setAnchor(undefined);
  }
  /**
   * True while the session is running. The recorder writes on the agent's own
   * event path, so a maintenance action that holds the write lock for a while
   * would make the agent wait: it is refused instead, before it is even offered.
   */
  function sessionRunning() {
    try {
      return props.ctx.data.session.status(props.input.sessionID) === "running";
    } catch {
      return false;
    }
  }
  /** Delete the recorded usage older than `days`, after asking. */
  async function prune(days) {
    if (props.maintenance === false) {
      props.ctx.ui.toast.show({
        message: "数据库维护已禁用",
        variant: "warning",
      });
      return;
    }
    if (!Number.isFinite(days)) return;
    if (sessionRunning()) {
      props.ctx.ui.toast.show({
        message: "会话正在运行：请等它空闲后再清理",
        variant: "warning",
      });
      return;
    }
    const info = database();
    const steps = info?.removable.find((option) => option.days === days)?.steps;
    const confirmed = await props.ctx.ui.dialog.confirm({
      title: `清理 ${days} 天前的记录`,
      message: `${steps === undefined ? "已记录的用量" : `${formatCount(info?.tables.find((table) => table.name === "steps")?.rows ?? 0)} 步中的 ${steps} 步`}将被删除。此操作不可撤销。`,
      label: {
        confirm: "清理",
        cancel: "保留",
      },
    });
    if (confirmed !== true) return;
    try {
      const result = await api().prune({
        days,
        confirm: true,
      });
      props.ctx.ui.toast.show({
        message: `已清理 ${result.steps} 步 · ${result.prompts} 条提示 · ${result.compactions} 次压缩 · ${result.usage} 条其他用量 · ${result.contextItems} 个上下文条目`,
        variant: "success",
      });
    } catch (cause) {
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
    }
    setAnchor(undefined);
    setTick((value) => value + 1);
    // A batched prune can have committed some batches before failing; the
    // sidebar reads the same server database but has no tick of its own.
    props.deps.bump?.();
  }
  /** Delete every recorded row, after asking. */
  async function wipe() {
    if (props.maintenance === false) {
      props.ctx.ui.toast.show({
        message: "数据库维护已禁用",
        variant: "warning",
      });
      return;
    }
    if (sessionRunning()) {
      props.ctx.ui.toast.show({
        message: "会话正在运行：请等它空闲后再清空",
        variant: "warning",
      });
      return;
    }
    const info = database();
    const steps = info?.tables.find((table) => table.name === "steps")?.rows ?? 0;
    const sessions = info?.tables.find((table) => table.name === "sessions")?.rows ?? 0;
    const confirmed = await props.ctx.ui.dialog.confirm({
      title: "清空全部已记录用量",
      message: `${formatCount(steps)} 步和 ${formatCount(sessions)} 个会话将被删除，包括其提示、压缩与其他用量。此操作不可撤销。`,
      label: {
        confirm: "清空",
        cancel: "保留",
      },
    });
    if (confirmed !== true) return;
    try {
      const result = await api().wipe({
        confirm: true,
      });
      props.ctx.ui.toast.show({
        message: `已清空 ${result.steps} 步 · ${result.prompts} 条提示 · ${result.compactions} 次压缩 · ${result.usage} 条其他用量 · ${result.contextItems} 个上下文条目 · ${result.sessions} 个会话`,
        variant: "success",
      });
    } catch (cause) {
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
    }
    setAnchor(undefined);
    setTick((value) => value + 1);
    // A batched wipe can have committed some batches before failing.
    props.deps.bump?.();
  }
  /** Price the historical steps the host recorded at $0. */
  async function backfillEstimates() {
    if (props.maintenance === false) {
      props.ctx.ui.toast.show({
        message: "数据库维护已禁用",
        variant: "warning",
      });
      return;
    }
    if (sessionRunning()) {
      props.ctx.ui.toast.show({
        message: "会话正在运行：请等它空闲后再回填",
        variant: "warning",
      });
      return;
    }
    const info = database();
    if (info !== undefined && info.schemaVersion < 10) {
      props.ctx.ui.toast.show({
        message: "记录器需先升级数据库，才能回填估算",
        variant: "warning",
      });
      return;
    }
    const candidates = info?.unpriced ?? 0;
    if (info !== undefined && candidates === 0) {
      props.ctx.ui.toast.show({
        message: "所有 $0 步骤都已有官方定价估算",
      });
      return;
    }
    const confirmed = await props.ctx.ui.dialog.confirm({
      title: "回填官方定价估算",
      message: `${formatCount(candidates)} 个按 $0 记录的步骤没有估算。已知目录价格的步骤将按当前目录价格填充；目录中已下架的模型保持未知。`,
      label: {
        confirm: "回填",
        cancel: "取消",
      },
    });
    if (confirmed !== true) return;
    try {
      const result = await api().backfill({
        confirm: true,
      });
      props.ctx.ui.toast.show({
        message: `已回填 ${formatCount(result.updated)} / ${formatCount(result.candidates)} 步`,
        variant: result.updated === 0 ? "warning" : "success",
      });
    } catch (cause) {
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
    }
    setTick((value) => value + 1);
    // A backfill can have committed some batches before failing; re-read even
    // when the final result is unknown.
    props.deps.bump?.();
  }
  /** Import derived metadata and sizes from OpenCode's own database. */
  async function backfillHost() {
    if (props.maintenance === false) {
      props.ctx.ui.toast.show({
        message: "数据库维护已禁用",
        variant: "warning",
      });
      return;
    }
    if (sessionRunning()) {
      props.ctx.ui.toast.show({
        message: "会话正在运行：请等它空闲后再回填",
        variant: "warning",
      });
      return;
    }
    const confirmed = await props.ctx.ui.dialog.confirm({
      title: "从 OpenCode 数据库回填",
      message:
        "把已知步骤的代理、提示/通知大小和工具输出大小从 OpenCode 数据库导入本数据库。只复制名称、大小与数量；不存储任何提示、回复或文件路径。",
      label: {
        confirm: "回填",
        cancel: "取消",
      },
    });
    if (confirmed !== true) return;
    try {
      const result = await api().backfillHost({
        confirm: true,
      });
      props.ctx.ui.toast.show({
        message: `主机回填：${result.agentSteps} 步代理 · ${result.prompts} 条提示 · ${result.contextItems} 个上下文条目`,
        variant: "success",
      });
    } catch (cause) {
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
    }
    setTick((value) => value + 1);
    props.deps.bump?.();
  }
  /** Give the space a prune freed back to the filesystem. */
  async function compact() {
    if (props.maintenance === false) {
      props.ctx.ui.toast.show({
        message: "数据库维护已禁用",
        variant: "warning",
      });
      return;
    }
    if (sessionRunning()) {
      props.ctx.ui.toast.show({
        message: "会话正在运行：请等它空闲后再整理",
        variant: "warning",
      });
      return;
    }
    const confirmed = await props.ctx.ui.dialog.confirm({
      title: "整理数据库",
      message: "SQLite 会重写文件以回收已删除行占用的空间。需要记录器空闲，可能需要一点时间。",
      label: {
        confirm: "整理",
        cancel: "取消",
      },
    });
    if (confirmed !== true) return;
    try {
      const result = await api().vacuum({
        confirm: true,
      });
      setBusy(false);
      props.ctx.ui.toast.show({
        message: `已整理：回收 ${(result.freed / 1_048_576).toFixed(1)} MB`,
        variant: "success",
      });
    } catch (cause) {
      setBusy(true);
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
    }
    setTick((value) => value + 1);
  }
  function back() {
    if (fixedContextDetailKey() !== undefined) setFixedContextDetailKey(undefined);
    if (detail() === undefined) return;
    setDetail(undefined);
    setAnchor(undefined);
  }
  async function pickFilter(kind) {
    let all;
    try {
      all = await api().filters();
    } catch (cause) {
      props.ctx.ui.toast.show({
        message: errorMessage(cause),
        variant: "warning",
      });
      return;
    }
    const list = kind === "model" ? all.models : all.providers;
    const current = settings();
    const selected = kind === "model" ? current.modelID : current.providerID;
    const value = await props.ctx.ui.dialog.select({
      title: kind === "model" ? "按模型筛选" : "按服务商筛选",
      current: selected,
      options: [
        {
          title: `不限 · 已观测 ${list.length} 个`,
          value: "",
        },
        ...list.map((entry) => ({
          title: entry.value,
          value: entry.value,
          description: `${entry.steps} 步`,
          category: kind,
        })),
      ],
    });
    if (value === undefined) return;
    props.update((draft) => {
      if (kind === "model") draft.modelID = value;
      else draft.providerID = value;
    });
    setAnchor(undefined);
    setDetail(undefined);
  }
  const command = (id, title, bind, run) => ({
    id,
    title,
    bind,
    run,
  });
  props.ctx.keymap.layer(() => {
    return {
      commands: [
        command("usage-insights.cursor.up", "上移", "up", () => move(-1)),
        command("usage-insights.cursor.down", "下移", "down", () => move(1)),
        command("usage-insights.cursor.up.alt", "上移", "k", () => move(-1)),
        command("usage-insights.cursor.down.alt", "下移", "j", () => move(1)),
        command("usage-insights.page.up", "上翻页", "pageup", () => move(-10)),
        command("usage-insights.page.down", "下翻页", "pagedown", () => move(10)),
        command("usage-insights.first", "第一行", "home", () => moveEdge(false)),
        command("usage-insights.last", "最后一行", "end", () => moveEdge(true)),
        command("usage-insights.drill", "打开所选行", "return", () => drill()),
        command("usage-insights.back", "返回", "backspace", () => back()),
        command("usage-insights.view.next", "下一视图", "]", () => {
          setHelp(false);
          props.update((draft) => {
            draft.view = nextIn(props.views, sanitizeSettings(draft, props.views).view, 1);
          });
        }),
        command("usage-insights.view.previous", "上一视图", "[", () => {
          setHelp(false);
          props.update((draft) => {
            draft.view = nextIn(props.views, sanitizeSettings(draft, props.views).view, -1);
          });
        }),
        command("usage-insights.range.next", "下一时间范围", "t", () =>
          props.update((draft) => {
            draft.range = nextIn(RANGE_KEYS, sanitizeSettings(draft).range, 1);
          }),
        ),
        command("usage-insights.range.previous", "上一时间范围", "shift+t", () =>
          props.update((draft) => {
            draft.range = nextIn(RANGE_KEYS, sanitizeSettings(draft).range, -1);
          }),
        ),
        command("usage-insights.sort.cycle", "切换排序列", "s", () =>
          props.update((draft) => {
            const state = sanitizeSettings(draft);
            draft.sort = nextSort(
              state.view,
              state.sort === "" ? defaultSort(state.view) : state.sort,
              1,
            );
          }),
        ),
        command("usage-insights.sort.reverse", "反转排序", "shift+s", () =>
          props.update((draft) => {
            draft.sortDesc = !sanitizeSettings(draft).sortDesc;
          }),
        ),
        command("usage-insights.dimension", "下一细分维度", "d", () =>
          props.update((draft) => {
            const state = sanitizeSettings(draft);
            draft.view = "models";
            draft.dimension = nextIn(DIMENSIONS, state.dimension, 1);
          }),
        ),
        command("usage-insights.bucket", "下一周期分组", "b", () =>
          props.update((draft) => {
            draft.granularity = nextIn(GRANULARITIES, sanitizeSettings(draft).granularity, 1);
            draft.view = "periods";
          }),
        ),
        command("usage-insights.scope", "切换回合范围", "a", () =>
          props.update((draft) => {
            const state = sanitizeSettings(draft);
            draft.view = "turns";
            // This-session range pins one session; there is no wider scope to
            // switch to, and the footer does not advertise the key either.
            if (state.range === "session") return;
            draft.turnsScope = state.turnsScope === "session" ? "all" : "session";
          }),
        ),
        command("usage-insights.filter.model", "按模型筛选", "m", () => void pickFilter("model")),
        command(
          "usage-insights.filter.provider",
          "按服务商筛选",
          "p",
          () => void pickFilter("provider"),
        ),
        command("usage-insights.filter.clear", "清除筛选", "x", () => {
          props.update((draft) => {
            draft.modelID = "";
            draft.providerID = "";
          });
          setAnchor(undefined);
        }),
        command("usage-insights.refresh", "刷新", "r", () => {
          setTick((value) => value + 1);
          setFixedContextRefresh((value) => value + 1);
          if (view() === QUOTA_VIEW) props.quota.refresh();
        }),
        command("usage-insights.backfill", "回填官方定价估算", "e", () => {
          if (view() === "db") void backfillEstimates();
        }),
        command("usage-insights.backfillHost", "从 OpenCode 数据库回填元数据", "i", () => {
          if (view() === "db") void backfillHost();
        }),
        command("usage-insights.vacuum", "整理数据库", "v", () => void compact()),
        command("usage-insights.help", "帮助", "?", () => setHelp((open) => !open)),
        command("usage-insights.fullscreen", "切换全屏", "f", () => props.input.toggleFullscreen()),
        command("usage-insights.close", "关闭用量面板", "escape", () => props.input.close()),
        ...props.views.map((name, index) =>
          command(`usage-insights.view.${name}`, `视图 ${name}`, String((index + 1) % 10), () => {
            setHelp(false);
            props.update((draft) => {
              draft.view = name;
            });
          }),
        ),
      ],
    };
  });
  // The host paints the panel surface with `background.raised.base` (and
  // `background.base` full screen), so the cursor has to step up a rung: a
  // `raised.base` band would be invisible on the panel it sits on. `raised.high`
  // is the token the host itself uses for a selected row on a raised surface.
  const selectedBackground = () => props.ctx.theme.background.raised.high;
  const cursorIndex = () => cursor();
  return (() => {
    var _el$ = _$createElement("box"),
      _el$2 = _$createElement("scrollbox"),
      _el$5 = _$createElement("text"),
      _el$6 = _$createElement("text");
    _$insertNode(_el$, _el$2);
    _$setProp(_el$, "flexDirection", "column");
    _$setProp(_el$, "paddingLeft", 1);
    _$setProp(_el$, "paddingRight", 1);
    _$insertNode(_el$2, _el$5);
    _$insertNode(_el$2, _el$6);
    _$use((target) => {
      scroller = target;
      // The scrollbox must not take focus: the layer above owns the keys,
      // and a focused scrollbox would swallow the arrows first.
      const focusable = target;
      if (focusable !== null && typeof focusable === "object") focusable.focusable = false;
    }, _el$2);
    _$setProp(_el$2, "flexGrow", 1);
    _$setProp(_el$2, "scrollY", true);
    _$setProp(_el$2, "verticalScrollbarOptions", {
      visible: true,
    });
    _$insert(
      _el$2,
      _$createComponent(For, {
        get each() {
          return header();
        },
        children: (line) =>
          _$createComponent(TuiPanelLine, {
            line: line,
            get theme() {
              return props.ctx.theme;
            },
          }),
      }),
      _el$5,
    );
    _$insert(
      _el$2,
      _$createComponent(For, {
        get each() {
          return content();
        },
        children: (line, index) => {
          const selected = () => index() === selectedLineIndex(content(), cursorIndex());
          return _$createComponent(TuiPanelLine, {
            line: line,
            get theme() {
              return props.ctx.theme;
            },
            get id() {
              return `line-${index()}`;
            },
            get bg() {
              return _$memo(() => !!selected())() ? selectedBackground() : undefined;
            },
            get attributes() {
              return _$memo(() => !!selected())() ? TextAttributes.BOLD : undefined;
            },
          });
        },
      }),
      _el$5,
    );
    _$insert(
      _el$2,
      _$createComponent(Show, {
        get when() {
          return loading();
        },
        get children() {
          var _el$3 = _$createElement("text");
          _$insertNode(_el$3, _$createTextNode(`加载中…`));
          _$effect((_$p) => _$setProp(_el$3, "fg", props.ctx.theme.text.muted, _$p));
          return _el$3;
        },
      }),
      _el$5,
    );
    _$insert(_el$6, () => keysFor(view(), settings().range));
    _$effect(
      (_p$) => {
        var _v$ = props.ctx.theme.text.muted,
          _v$2 = props.ctx.theme.text.muted;
        _v$ !== _p$.e && (_p$.e = _$setProp(_el$5, "fg", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = _$setProp(_el$6, "fg", _v$2, _p$.t));
        return _p$;
      },
      {
        e: undefined,
        t: undefined,
      },
    );
    return _el$;
  })();
}
/** Line index under the cursor, so the renderer can highlight exactly one row. */
function selectedLineIndex(lines, cursor) {
  let seen = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].row === undefined) continue;
    seen += 1;
    if (seen === cursor) return index;
  }
  return -1;
}
