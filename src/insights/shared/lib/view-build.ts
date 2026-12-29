/**
 * Pure builders from query results to the native Desktop view model.
 *
 * Every view is built from the same inputs the monospace formatter uses, so
 * the TUI and Desktop keep the same numbers while the Desktop draws cards,
 * rounded meters and native charts.
 */
import {
  DEFAULT_FIELDS,
  DEFAULT_LABELS,
  displayTotals,
  formatClock,
  formatCost,
  formatDuration,
  formatMoney,
  formatSpend,
  formatTokens,
  type LineFields,
  type LineLabels,
} from "./core.js";
import { hitTone } from "./graph.js";
import {
  count,
  formatCount,
  formatGap,
  formatMs,
  formatPercent,
  formatRateValue,
  formatTps,
  granularityLabel,
  usageBuckets,
  type ActivityPoint,
  type CacheModelRow,
  type CacheSeriesPoint,
  type LineFormatOptions,
  type PanelRow,
  type UsageBuckets,
} from "./panel-data.js";
import type {
  AgentUsage,
  CacheDropRow,
  CacheStats,
  ContextStats,
  ConversationUsage,
  CoverageReport,
  DbInfo,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  LatencyStats,
  ModelUsage,
  Overview,
  PeriodGranularity,
  PeriodRow,
  ProviderRow,
  ProviderSummary,
  Recommendation,
  SessionUsage,
  StartCostRow,
  TtlEvidenceRow,
  TurnUsage,
} from "./types.js";
import { billedTokens, modelKey } from "./usage.js";
import {
  LOSS_BADGE,
  PROMPT_LEGEND_HELP,
  lossBadge,
  lossLegend,
  nativeTone,
  type NativeAxisLabel,
  type NativeBlock,
  type NativeChartColumn,
  type NativeMetric,
  type NativeRow,
  type NativeStat,
  type NativeTableCell,
  type NativeTableColumn,
  type NativeTableRow,
  type NativeTone,
  type NativeView,
} from "./view-model.js";

type ScopeUsage = {
  steps: number;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost?: number | undefined;
  sessions?: number | undefined;
  prompts?: number | undefined;
  otherCost?: number | undefined;
  firstAt?: number | undefined;
  lastAt?: number | undefined;
  tps?: number | undefined;
  requestTps?: number | undefined;
  ttft?: number | undefined;
};

const COLUMN_HELP = {
  model: "模型与变体（或模型家族）。",
  provider: "服务商 id；该步没有服务商时显示未知。",
  agent: "产生该步骤的代理。",
  steps: "当前选择中记录的步骤数。",
  sessions: "当前选择中有至少一步的会话数。",
  prompts: "当前选择中记录的提示数。",
  prompt: "服务商看到的全部内容：缓存 + 全新 + 写入。",
  cached: "从服务商提示词缓存读取的提示 Token。",
  write: "写入服务商提示词缓存的提示 Token。",
  hit: "缓存 / 提示，按当前选择加权。",
  hitP50: "每步缓存命中率的中位数：可发现分裂模式。",
  out: "生成的全部内容：可见输出 + 推理。",
  cost: "是钱不是 Token：回合累计每一步；$0 不显示。",
  share: "占当前选择提示 Token 的比例。",
  tps: "首 Token 到最后分块的每秒 Token 数（p50）。",
  ttft: "请求发出到首个流式 Token 的毫秒数（p50）。",
  wall: "请求到步骤完成（p50）。",
  stream: "请求到最后流式分块（p50）。",
} as const;

function spendText(usage: { cost: number; listCost: number }, estimates: boolean): string {
  return (
    (estimates ? formatMoney(usage.cost, usage.listCost) : undefined) ?? formatCost(usage.cost)
  );
}

function promptOf(usage: { input: number; cached: number; cacheWrite: number }): number {
  return usage.input + usage.cached + usage.cacheWrite;
}

function modelLabel(modelID: string, variant: string | undefined): string {
  return `${modelID}${variant === undefined ? "" : ` ${variant}`}`;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function basename(path: string): string {
  if (path === "") return "";
  const parts = path.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function titleOf(title: string): string {
  return title.trim() || "未命名";
}

function bucketLabel(at: number, bucketMs: number): string {
  const date = new Date(at);
  return bucketMs >= 86_400_000
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })
    : date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function hitViewTone(hit: number | undefined): NativeTone {
  return nativeTone(hitTone(hit));
}

function hitStat(hit: number | undefined): NativeStat {
  return {
    label: "命中",
    text: formatPercent(hit),
    tone: hitViewTone(hit),
    ...(hit !== undefined
      ? { meter: Math.max(0, Math.min(1, hit)), meterTone: hitViewTone(hit) }
      : {}),
  };
}

function textCell(text: string, tone?: NativeTone): NativeTableCell {
  return { text, ...(tone !== undefined ? { tone } : {}) };
}

function hitTableCell(hit: number | undefined): NativeTableCell {
  return {
    text: formatPercent(hit),
    tone: hitViewTone(hit),
    ...(hit !== undefined
      ? { meter: Math.max(0, Math.min(1, hit)), meterTone: hitViewTone(hit) }
      : {}),
  };
}

function shareTableCell(ratio: number | undefined): NativeTableCell {
  return {
    text: formatPercent(ratio, 0),
    tone: "base",
    ...(ratio !== undefined ? { meter: Math.max(0, Math.min(1, ratio)), meterTone: "accent" } : {}),
  };
}

function keptTableCell(ratio: number | undefined): NativeTableCell {
  const tone: NativeTone =
    ratio === undefined ? "muted" : ratio >= 0.99 ? "success" : ratio <= 0 ? "warning" : "accent";
  return {
    text: formatPercent(ratio, 0),
    tone,
    ...(ratio !== undefined ? { meter: Math.max(0, Math.min(1, ratio)), meterTone: tone } : {}),
  };
}

function scopeBlocks(
  usage: ScopeUsage,
  scope: "all" | "session",
  estimates: boolean,
): [NativeBlock, NativeBlock] {
  const buckets = usageBuckets(usage);
  const fresh = Math.max(0, buckets.prompt - buckets.cached - buckets.cacheWrite);
  const segments = [
    {
      value: buckets.cached,
      tone: "success" as NativeTone,
      help: `${formatTokens(buckets.cached)} 缓存 · 占提示 ${formatPercent(buckets.hit, 1)}`,
    },
    {
      value: fresh,
      tone: "accent" as NativeTone,
      help: `${formatTokens(fresh)} 全新 · 占提示 ${formatPercent(buckets.prompt > 0 ? fresh / buckets.prompt : undefined, 1)}`,
    },
    {
      value: buckets.cacheWrite,
      tone: "muted" as NativeTone,
      help: `${formatTokens(buckets.cacheWrite)} 缓存写入 · 占提示 ${formatPercent(buckets.prompt > 0 ? buckets.cacheWrite / buckets.prompt : undefined, 1)}`,
    },
  ].filter((segment) => segment.value > 0);
  const composition: NativeBlock = {
    kind: "composition",
    ratio: buckets.hit,
    ratioText: `缓存命中 ${formatPercent(buckets.hit, 1)}`,
    ratioTone: hitViewTone(buckets.hit),
    segments,
    legend: [
      {
        label: `缓存 ${formatTokens(buckets.cached)}`,
        tone: "success",
        help: PROMPT_LEGEND_HELP.cached,
      },
      { label: `全新 ${formatTokens(fresh)}`, tone: "accent", help: PROMPT_LEGEND_HELP.fresh },
      {
        label: `写入 ${formatTokens(buckets.cacheWrite)}`,
        tone: "muted",
        help: PROMPT_LEGEND_HELP.write,
      },
    ],
  };
  const window = scope === "session" ? "本会话" : "本时间范围";
  const metrics: NativeMetric[] = [
    {
      label: "提示",
      text: formatTokens(buckets.prompt),
      value: buckets.prompt,
      help: "服务商看到的全部内容：缓存 + 全新 + 写入",
    },
    {
      label: "输入",
      text: formatTokens(buckets.input),
      value: buckets.input,
      help: "未缓存部分：全新输入 + 缓存写入",
    },
    {
      label: "输出",
      text: formatTokens(buckets.output),
      value: buckets.output,
      help: "生成的全部内容：可见输出 + 推理",
    },
  ];
  if (buckets.reasoning > 0) {
    metrics.push({
      label: "推理",
      text: formatTokens(buckets.reasoning),
      value: buckets.reasoning,
      help: "输出的一部分",
    });
  }
  metrics.push({
    label: "成本",
    text: spendText(buckets, estimates),
    value: buckets.cost,
    help: "是钱不是 Token：回合累计每一步；$0 不显示",
  });
  if (usage.tps !== undefined) {
    metrics.push({
      label: "tps",
      text: formatTps(usage.tps),
      value: usage.tps,
      help: "输出+推理 / 首 Token → 最后分块（OpenCode 口径）",
    });
  }
  if (usage.requestTps !== undefined) {
    metrics.push({
      label: "rtps",
      text: formatTps(usage.requestTps),
      value: usage.requestTps,
      help: "输出+推理 / 请求 → 最后分块（含 TTFT）",
    });
  }
  if (usage.ttft !== undefined) {
    metrics.push({
      label: "ttft p50",
      text: formatMs(usage.ttft),
      value: usage.ttft,
      help: "请求 → 首个流式 Token · 各步骤的中位数",
    });
  }
  metrics.push({
    label: "步数",
    text: formatCount(buckets.steps),
    value: buckets.steps,
    help: `${window}内记录的步骤数`,
  });
  if (scope === "all" && usage.sessions !== undefined) {
    metrics.push({
      label: "会话",
      text: formatCount(usage.sessions),
      value: usage.sessions,
      help: "有至少一条记录步骤的会话",
    });
  }
  if (scope === "all" && usage.prompts !== undefined) {
    metrics.push({
      label: "提示数",
      text: formatCount(usage.prompts),
      value: usage.prompts,
      help: "本时间范围内记录的提示数",
    });
  }
  if ((usage.otherCost ?? 0) > 0) {
    metrics.push({
      label: "其他",
      text: `${formatCost(usage.otherCost ?? 0)} 压缩/标题`,
      value: usage.otherCost,
      help: "压缩/标题用量：没有助手步骤的花费",
    });
  }
  metrics.push({
    label: "首次",
    text: usage.firstAt === undefined ? "–" : new Date(usage.firstAt).toLocaleString("en-GB"),
    help: `${window}内第一条记录步骤`,
  });
  metrics.push({
    label: "最近",
    text: usage.lastAt === undefined ? "–" : new Date(usage.lastAt).toLocaleString("en-GB"),
    help: `${window}内最后一条记录步骤`,
  });
  return [composition, { kind: "metrics", metrics }];
}

/** Native side panels are narrower than the TUI text chart: keep bars wide enough to read. */
export const NATIVE_CHART_COLUMNS = 28;

function chartBucketSize(count: number): number {
  return count <= NATIVE_CHART_COLUMNS ? 1 : Math.ceil(count / NATIVE_CHART_COLUMNS);
}

function activityBlock(activity: readonly ActivityPoint[]): NativeBlock | undefined {
  if (activity.length <= 1) return undefined;
  const bucket = chartBucketSize(activity.length);
  const points: ActivityPoint[] = [];
  const columns: NativeChartColumn[] = [];
  for (let start = 0; start < activity.length; start += bucket) {
    const group = activity.slice(start, start + bucket);
    const first = group[0]!;
    const last = group[group.length - 1]!;
    const steps = group.reduce((sum, point) => sum + point.steps, 0);
    const fresh = group.reduce((sum, point) => sum + point.fresh, 0);
    const cached = group.reduce((sum, point) => sum + point.cached, 0);
    const write = group.reduce((sum, point) => sum + point.write, 0);
    const point: ActivityPoint = {
      at: first.at,
      bucketMs: first.bucketMs,
      steps,
      fresh,
      cached,
      write,
    };
    points.push(point);
    const prompt = cached + fresh + write;
    const hit = prompt > 0 ? cached / prompt : undefined;
    const firstLabel = bucketLabel(first.at, first.bucketMs);
    const lastLabel = bucketLabel(last.at, last.bucketMs);
    const range = group.length > 1 ? `${firstLabel} – ${lastLabel}` : firstLabel;
    const parts = [
      range,
      ...(group.length > 1 ? [count(group.length, "个分组")] : []),
      count(steps, "步"),
      `提示 ${formatTokens(prompt)}`,
      `命中 ${formatPercent(hit, 1)}`,
      `缓存 ${formatTokens(cached)}`,
      `全新 ${formatTokens(fresh)}`,
      `写入 ${formatTokens(write)}`,
    ];
    columns.push({
      label: parts.join(" · "),
      segments: [
        {
          value: cached,
          tone: "success",
          help: `${formatTokens(cached)} 缓存 · 占提示 ${formatPercent(prompt > 0 ? cached / prompt : undefined, 1)}`,
        },
        {
          value: fresh,
          tone: "accent",
          help: `${formatTokens(fresh)} 全新 · 占提示 ${formatPercent(prompt > 0 ? fresh / prompt : undefined, 1)}`,
        },
        {
          value: write,
          tone: "muted",
          help: `${formatTokens(write)} 缓存写入 · 占提示 ${formatPercent(prompt > 0 ? write / prompt : undefined, 1)}`,
        },
      ],
    });
  }
  const middle = Math.floor(points.length / 2);
  const axis: NativeAxisLabel[] = [
    { index: 0, text: bucketLabel(points[0]!.at, points[0]!.bucketMs) },
    ...(points.length > 2
      ? [{ index: middle, text: bucketLabel(points[middle]!.at, points[middle]!.bucketMs) }]
      : []),
    {
      index: points.length - 1,
      text: bucketLabel(points[points.length - 1]!.at, points[points.length - 1]!.bucketMs),
    },
  ];
  return {
    kind: "chart",
    title: "活跃度",
    caption: `${count(activity.length, "个分组")} · 提示 Token${bucket > 1 ? " · 已分组" : ""}`,
    help: "每个时间分组的提示 Token，按缓存、全新与缓存写入拆分",
    columns,
    axis,
    legend: [
      { label: "缓存", tone: "success", help: PROMPT_LEGEND_HELP.cached },
      { label: "全新", tone: "accent", help: PROMPT_LEGEND_HELP.fresh },
      { label: "写入", tone: "muted", help: PROMPT_LEGEND_HELP.write },
    ],
  };
}

function coverageCell(ratio: number, text: string, help?: string): NativeTableCell {
  return {
    text,
    tone: "base",
    meter: Math.max(0, Math.min(1, ratio)),
    meterTone: "accent",
    ...(help !== undefined ? { help } : {}),
  };
}

function coverageBlock(coverage: CoverageReport): NativeBlock {
  const share = (missing: number): string =>
    coverage.steps === 0 ? "–" : `${((missing / coverage.steps) * 100).toFixed(1)}%`;
  const ratioOf = (missing: number): number =>
    coverage.steps === 0 ? 1 : 1 - missing / coverage.steps;
  const eligibleTps = Math.max(0, coverage.steps - coverage.missingTps);
  const ttftRatio =
    eligibleTps === 0 ? 1 : Math.max(0, Math.min(1, 1 - coverage.missingFirstToken / eligibleTps));
  const ttftMissingShare =
    eligibleTps === 0 ? "–" : `${((coverage.missingFirstToken / eligibleTps) * 100).toFixed(1)}%`;
  const stepsText = count(coverage.steps, "步");
  const fields: readonly NativeTableColumn[] = [
    { key: "item", label: "项目", grow: 1.3, help: "这一行测量的内容。" },
    {
      key: "coverage",
      label: "覆盖率",
      align: "right",
      grow: 1.3,
      help: "所选时间范围内记录了该数据的步骤占比。",
    },
    {
      key: "detail",
      label: "明细",
      align: "right",
      grow: 1.9,
      help: "缺失该数据的步骤数与占比。",
    },
  ];
  const modelsRatio = ratioOf(coverage.missingModel);
  const modelsHelp = `${formatPercent(modelsRatio, 1)} 的${stepsText}有已知模型（缺失 ${formatCount(
    coverage.missingModel,
  )} 步）。共 ${formatCount(coverage.models)} 个模型/变体身份。`;
  const providersRatio = ratioOf(coverage.missingProvider);
  const providersHelp = `${formatPercent(providersRatio, 1)} 的${stepsText}有已知服务商（缺失 ${formatCount(
    coverage.missingProvider,
  )} 步）。共 ${formatCount(coverage.providers)} 个服务商。`;
  const tpsRatio = ratioOf(coverage.missingTps);
  const tpsHelp = `${formatPercent(tpsRatio, 1)} 的${stepsText}有有效的每秒 Token 计时（缺失 ${formatCount(
    coverage.missingTps,
  )} 步）：输出 + 推理 > 0 且 created → streamed 窗口有效。`;
  const ttftHelp = `在 ${formatCount(
    eligibleTps,
  )} 个 TPS 可用步骤中，${formatPercent(ttftRatio, 1)} 有首 Token 计时（缺失 ${formatCount(coverage.missingFirstToken)} 步，${ttftMissingShare}）。没有 TPS 计时的步骤不计入。`;
  const settledRatio = ratioOf(coverage.unsettled);
  const finishedHelp = `有完成原因或完成时间的步骤：${formatPercent(
    settledRatio,
    1,
  )} 的${stepsText}已完成；${formatCount(coverage.unsettled)} 步尚无完成原因。`;
  const windowHelp = `所选时间范围内第一条与最后一条记录步骤。`;
  const rows: NativeTableRow[] = [
    {
      key: "models",
      cells: [
        { text: "模型", help: modelsHelp },
        coverageCell(modelsRatio, formatPercent(modelsRatio, 1), modelsHelp),
        {
          text:
            coverage.missingModel > 0
              ? `${count(coverage.models, "个模型")} · ${count(coverage.missingModel, "步")} 缺失（${share(coverage.missingModel)}）`
              : count(coverage.models, "个模型"),
          help: modelsHelp,
        },
      ],
      help: modelsHelp,
    },
    {
      key: "providers",
      cells: [
        { text: "服务商", help: providersHelp },
        coverageCell(providersRatio, formatPercent(providersRatio, 1), providersHelp),
        {
          text:
            coverage.missingProvider > 0
              ? `${count(coverage.providers, "个服务商")} · ${count(coverage.missingProvider, "步")} 缺失（${share(coverage.missingProvider)}）`
              : count(coverage.providers, "个服务商"),
          help: providersHelp,
        },
      ],
      help: providersHelp,
    },
    {
      key: "tps",
      cells: [
        { text: "TPS 计时", help: tpsHelp },
        coverageCell(tpsRatio, formatPercent(tpsRatio, 1), tpsHelp),
        {
          text:
            coverage.missingTps > 0
              ? `${count(coverage.missingTps, "步")} 缺失（${share(coverage.missingTps)}）`
              : "0 步缺失",
          help: tpsHelp,
        },
      ],
      help: tpsHelp,
    },
    {
      key: "ttft",
      cells: [
        { text: "TTFT", help: ttftHelp },
        coverageCell(ttftRatio, formatPercent(ttftRatio, 1), ttftHelp),
        {
          text: `${formatCount(coverage.missingFirstToken)} / ${count(eligibleTps, "步")} 缺失${
            eligibleTps > 0 ? `（${ttftMissingShare}）` : ""
          }`,
          help: ttftHelp,
        },
      ],
      help: ttftHelp,
    },
    {
      key: "finished",
      cells: [
        { text: "完成", help: finishedHelp },
        coverageCell(settledRatio, formatPercent(settledRatio, 1), finishedHelp),
        {
          text:
            coverage.unsettled > 0
              ? `${count(coverage.unsettled, "步")} 未完成（${share(coverage.unsettled)}）`
              : "0 步未完成",
          help: finishedHelp,
        },
      ],
      help: finishedHelp,
    },
    {
      key: "window",
      cells: [
        { text: "窗口", help: windowHelp },
        { text: "", help: windowHelp },
        { text: "", help: windowHelp },
      ],
      note: `${coverage.firstAt === undefined ? "–" : new Date(coverage.firstAt).toLocaleString("en-GB")} → ${
        coverage.lastAt === undefined ? "–" : new Date(coverage.lastAt).toLocaleString("en-GB")
      }`,
      help: windowHelp,
    },
  ];
  return {
    kind: "table",
    title: "数据覆盖",
    help: "所选时间范围内记录数据的完整程度：记录了各字段的步骤占比。",
    fields,
    rows,
  };
}

export function overviewView(data: {
  usage: Overview;
  session?: Overview | undefined;
  subagents?: readonly SessionUsage[] | undefined;
  range: string;
  activity?: readonly ActivityPoint[] | undefined;
  coverage?: CoverageReport | undefined;
  estimates?: boolean | undefined;
}): NativeView {
  const estimates = data.estimates !== false;
  const blocks: NativeBlock[] = [...scopeBlocks(data.usage, "all", estimates)];
  const activity = data.activity === undefined ? undefined : activityBlock(data.activity);
  if (activity !== undefined) blocks.push(activity);
  if (data.session !== undefined && data.range !== "session") {
    blocks.push({ kind: "heading", title: "本会话" });
    blocks.push(...scopeBlocks(data.session, "session", estimates));
  }
  if (data.session !== undefined && data.subagents !== undefined && data.subagents.length > 0) {
    const steps = data.subagents.reduce((sum, row) => sum + row.steps, 0);
    const cost = data.subagents.reduce((sum, row) => sum + row.cost, 0);
    const listCost = data.subagents.reduce((sum, row) => sum + row.listCost, 0);
    blocks.push({
      kind: "text",
      text: `子代理 ${count(data.subagents.length, "个会话")} · ${count(steps, "步")} · ${formatSpend(
        cost,
        estimates ? listCost : 0,
      )}（仅子代理自身会话）`,
    });
  }
  if (data.coverage !== undefined) blocks.push(coverageBlock(data.coverage));
  return { title: "overview", blocks };
}

// ---------------------------------------------------------------------------
// Models
// ---------------------------------------------------------------------------

export type ModelViewExtras = {
  cache?: Map<string, CacheStats> | undefined;
  switches?:
    | Map<string, { changes: number; providerChanges: number; cacheLost: number }>
    | undefined;
};

const MODEL_TONES: readonly NativeTone[] = ["success", "accent", "muted", "base"];

export function modelsView(
  rows: readonly ModelUsage[],
  extras?: ModelViewExtras,
  limit = 40,
  estimates = true,
): NativeView {
  const blocks: NativeBlock[] = [];
  const prompts = new Map(rows.map((row) => [row, usageBuckets(row.totals).prompt]));
  const totalPrompt = rows.reduce((sum, row) => sum + (prompts.get(row) ?? 0), 0);
  const top = [...rows]
    .sort((left, right) => (prompts.get(right) ?? 0) - (prompts.get(left) ?? 0))
    .slice(0, 6);
  if (totalPrompt > 0) {
    const shareOf = (row: ModelUsage): number => (prompts.get(row) ?? 0) / totalPrompt;
    blocks.push({
      kind: "composition",
      title: "提示 Token 占比",
      caption: `${count(rows.length, "个模型")} · 前列模型`,
      help: "各模型的提示 Token；每段是一个模型占总提示的比例。",
      segments: top.map((row, index) => ({
        value: prompts.get(row) ?? 0,
        tone: MODEL_TONES[index % MODEL_TONES.length]!,
        help: `${modelLabel(row.modelID, row.variant)} · 提示 ${formatTokens(prompts.get(row) ?? 0)} · ${formatPercent(shareOf(row), 0)}`,
      })),
      legend: top.map((row, index) => ({
        label: `${modelLabel(row.modelID, row.variant)} ${formatPercent(shareOf(row), 0)}`,
        tone: MODEL_TONES[index % MODEL_TONES.length]!,
        help: `提示 Token ${formatTokens(prompts.get(row) ?? 0)}`,
      })),
    });
  }
  const fields: readonly NativeTableColumn[] = [
    { key: "model", label: "模型", grow: 1.9, help: COLUMN_HELP.model },
    { key: "steps", label: "步数", align: "right", grow: 0.7, help: COLUMN_HELP.steps },
    {
      key: "prompt",
      label: "提示",
      align: "right",
      grow: 0.95,
      hideBelow: 320,
      help: COLUMN_HELP.prompt,
    },
    {
      key: "cached",
      label: "缓存",
      align: "right",
      grow: 0.95,
      hideBelow: 390,
      help: COLUMN_HELP.cached,
    },
    { key: "hit", label: "命中", align: "right", grow: 1.35, help: COLUMN_HELP.hit },
    { key: "out", label: "输出", align: "right", grow: 0.8, hideBelow: 470, help: COLUMN_HELP.out },
    { key: "cost", label: "成本", align: "right", grow: 1, help: COLUMN_HELP.cost },
    {
      key: "share",
      label: "占比",
      align: "right",
      grow: 1.3,
      hideBelow: 420,
      help: COLUMN_HELP.share,
    },
  ];
  const tableRows: NativeTableRow[] = rows.slice(0, limit).map((model) => {
    const buckets = usageBuckets(model.totals);
    const key = modelKey(model.modelID, model.variant);
    const cache = extras?.cache?.get(key);
    const switches = extras?.switches?.get(key);
    const hit = cache?.hit ?? buckets.hit;
    const details: string[] = [];
    if (cache !== undefined) details.push(`命中 p50 ${formatPercent(cache.hitP50)}`);
    let lost = false;
    if (switches !== undefined && switches.changes > 0) {
      const scope =
        switches.providerChanges > 0
          ? `（其中 ${formatCount(switches.providerChanges)} 次服务商切换）`
          : "";
      details.push(`${count(switches.changes, "次切换")}${scope}`);
      if (switches.cacheLost > 0) {
        details.push(`切换时丢失 ${formatTokens(switches.cacheLost)}`);
        lost = true;
      }
    }
    const providers = unique(model.providers.map((provider) => provider.providerID)).join(", ");
    const note = [providers, details.join(" · ")].filter((value) => value !== "").join(" · ");
    return {
      key,
      cells: [
        {
          text: modelLabel(model.modelID, model.variant),
          ...(lost ? { badge: LOSS_BADGE, badgeTone: "warning" as NativeTone } : {}),
        },
        textCell(formatCount(buckets.steps)),
        textCell(formatTokens(buckets.prompt)),
        textCell(formatTokens(buckets.cached)),
        hitTableCell(hit),
        textCell(formatTokens(buckets.output)),
        textCell(formatSpend(buckets.cost, estimates ? buckets.listCost : 0)),
        shareTableCell(totalPrompt > 0 ? (prompts.get(model) ?? 0) / totalPrompt : undefined),
      ],
      ...(note !== "" ? { note } : {}),
      row: {
        kind: "model",
        value: model.modelID,
        ...(model.variant !== undefined ? { variant: model.variant } : {}),
      },
    };
  });
  blocks.push({
    kind: "table",
    title: "模型",
    caption: `${count(rows.length, "个模型")} · 提示 Token、缓存复用与占比`,
    fields,
    rows: tableRows,
    ...(rows.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
    ...(rows.length > limit
      ? { more: `… 还有 ${count(rows.length - limit, "个模型")} · 缩小时间范围或添加筛选` }
      : {}),
  });
  return { title: "models", blocks };
}

const PROVIDER_FIELDS: readonly NativeTableColumn[] = [
  { key: "provider", label: "服务商", grow: 1.65, help: COLUMN_HELP.provider },
  {
    key: "models",
    label: "模型数",
    align: "right",
    grow: 0.7,
    hideBelow: 390,
    help: "经该服务商见过的不同模型数。",
  },
  { key: "steps", label: "步数", align: "right", grow: 0.8, help: COLUMN_HELP.steps },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.25,
    hideBelow: 330,
    help: COLUMN_HELP.share,
  },
  {
    key: "prompt",
    label: "提示",
    align: "right",
    grow: 1,
    hideBelow: 360,
    help: COLUMN_HELP.prompt,
  },
  {
    key: "cached",
    label: "缓存",
    align: "right",
    grow: 1,
    hideBelow: 420,
    help: COLUMN_HELP.cached,
  },
  { key: "hit", label: "命中", align: "right", grow: 1.3, help: COLUMN_HELP.hit },
  {
    key: "tps",
    label: "tps p50",
    align: "right",
    grow: 0.9,
    hideBelow: 480,
    help: COLUMN_HELP.tps,
  },
  {
    key: "ttft",
    label: "ttft p50",
    align: "right",
    grow: 0.9,
    hideBelow: 520,
    help: COLUMN_HELP.ttft,
  },
  { key: "wall", label: "耗时", align: "right", grow: 0.8, hideBelow: 560, help: COLUMN_HELP.wall },
  { key: "cost", label: "成本", align: "right", grow: 1, help: COLUMN_HELP.cost },
];

function providerSummaryRows(
  rows: readonly ProviderSummary[],
  limit: number,
  estimates: boolean,
): { rows: NativeTableRow[]; more?: string } {
  const tableRows: NativeTableRow[] = rows.slice(0, limit).map((row, index) => ({
    key: `${row.provider ?? "unknown"}#${index}`,
    cells: [
      textCell(row.provider ?? "–（未知）"),
      textCell(formatCount(row.models.length)),
      textCell(formatCount(row.usage.steps)),
      shareTableCell(row.share),
      textCell(formatTokens(row.cache.prompt)),
      textCell(formatTokens(row.cache.cached)),
      hitTableCell(row.cache.hit),
      textCell(formatTps(row.tps)),
      textCell(formatMs(row.ttft)),
      textCell(formatMs(row.wall)),
      textCell(formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0)),
    ],
    ...(row.provider === undefined ? { tone: "muted" as NativeTone } : {}),
    ...(row.provider !== undefined
      ? { row: { kind: "provider" as const, value: row.provider } }
      : {}),
  }));
  return {
    rows: tableRows,
    ...(rows.length > limit ? { more: `… 还有 ${count(rows.length - limit, "个服务商")}` } : {}),
  };
}

export function providerSummaryView(
  rows: readonly ProviderSummary[],
  limit = 40,
  estimates = true,
): NativeView {
  const { rows: tableRows, more } = providerSummaryRows(rows, limit, estimates);
  return {
    title: "models",
    blocks: [
      {
        kind: "table",
        title: "服务商",
        caption: `${count(rows.length, "个服务商")} · 提示 Token、缓存复用与延迟`,
        fields: PROVIDER_FIELDS,
        rows: tableRows,
        ...(rows.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
        ...(more !== undefined ? { more } : {}),
      },
    ],
  };
}

export function agentsView(rows: readonly AgentUsage[], limit = 40, estimates = true): NativeView {
  const totalPrompt = rows.reduce((sum, row) => sum + promptOf(row.usage), 0);
  const fields: readonly NativeTableColumn[] = [
    { key: "agent", label: "代理", grow: 1.7, help: COLUMN_HELP.agent },
    { key: "steps", label: "步数", align: "right", grow: 0.75, help: COLUMN_HELP.steps },
    {
      key: "sess",
      label: "会话",
      align: "right",
      grow: 0.7,
      hideBelow: 380,
      help: COLUMN_HELP.sessions,
    },
    {
      key: "prompt",
      label: "提示",
      align: "right",
      grow: 1,
      hideBelow: 330,
      help: COLUMN_HELP.prompt,
    },
    {
      key: "cached",
      label: "缓存",
      align: "right",
      grow: 1,
      hideBelow: 400,
      help: COLUMN_HELP.cached,
    },
    { key: "hit", label: "命中", align: "right", grow: 1.3, help: COLUMN_HELP.hit },
    {
      key: "out",
      label: "输出",
      align: "right",
      grow: 0.85,
      hideBelow: 480,
      help: COLUMN_HELP.out,
    },
    { key: "cost", label: "成本", align: "right", grow: 0.95, help: COLUMN_HELP.cost },
    {
      key: "share",
      label: "占比",
      align: "right",
      grow: 1.3,
      hideBelow: 400,
      help: COLUMN_HELP.share,
    },
  ];
  const tableRows: NativeTableRow[] = rows.slice(0, limit).map((row) => {
    const prompt = promptOf(row.usage);
    return {
      key: row.agent,
      cells: [
        textCell(row.agent),
        textCell(formatCount(row.usage.steps)),
        textCell(formatCount(row.sessions)),
        textCell(formatTokens(prompt)),
        textCell(formatTokens(row.usage.cached)),
        hitTableCell(prompt > 0 ? row.usage.cached / prompt : undefined),
        textCell(formatTokens(row.usage.output + row.usage.reasoning)),
        textCell(spendText(row.usage, estimates)),
        shareTableCell(totalPrompt > 0 ? prompt / totalPrompt : undefined),
      ],
    };
  });
  return {
    title: "models",
    blocks: [
      {
        kind: "table",
        title: "代理",
        caption: `${count(rows.length, "个代理")} · 提示 Token 占比`,
        fields,
        rows: tableRows,
        ...(rows.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
        ...(rows.length > limit
          ? { more: `… 还有 ${count(rows.length - limit, "个代理")} · 缩小时间范围` }
          : {}),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export function tokensView(data: {
  tokens: number;
  steps: number;
  conversations: number;
  subagents: number;
  cacheHit: number | undefined;
  burn: { tokens: number; perHour: number };
  context: ContextStats;
  start: readonly StartCostRow[];
  recommendations: readonly Recommendation[];
}): NativeView {
  const metrics: NativeMetric[] = [
    {
      label: "Token",
      text: formatTokens(data.tokens),
      value: data.tokens,
      help: "计费 Token：范围内的提示 + 输出（含推理）。",
    },
    {
      label: "步数",
      text: formatCount(data.steps),
      value: data.steps,
      help: "该时间范围内记录的步骤数。",
    },
    {
      label: "会话数",
      text: formatCount(data.conversations),
      value: data.conversations,
      help: "该时间范围内的会话根数。",
    },
    {
      label: "子代理",
      text: formatCount(data.subagents),
      value: data.subagents,
      help: "该时间范围内的子代理会话数。",
    },
    {
      label: "缓存命中",
      text: formatPercent(data.cacheHit, 0),
      value: data.cacheHit,
      help: "缓存 / 提示，按该范围加权。",
    },
    {
      label: "近 5 小时 Token",
      text: formatTokens(data.burn.tokens),
      value: data.burn.tokens,
      help: `近 5 小时 · ${formatTokens(data.burn.tokens)} Token`,
    },
    {
      label: "消耗速度",
      text: `${formatTokens(data.burn.perHour)}/小时`,
      value: data.burn.perHour,
      help: "近 5 小时的每小时 Token 数",
    },
    {
      label: "上下文均值",
      text: formatTokens(data.context.meanContext),
      value: data.context.meanContext,
      help: "范围内每步提示大小的均值。",
    },
    {
      label: "上下文峰值",
      text: formatTokens(data.context.maxContext),
      value: data.context.maxContext,
      help: "范围内单步记录到的最大提示。",
    },
    {
      label: "超过 300k",
      text: `${formatCount(data.context.stepsOver300k)} 步`,
      value: data.context.stepsOver300k,
      help: `范围内共 ${formatCount(data.context.steps)} 步`,
    },
  ];
  const blocks: NativeBlock[] = [
    {
      kind: "metrics",
      title: "Token",
      metrics,
      help: "该范围内的 Token 总量、缓存复用、消耗速度与上下文大小。",
    },
    { kind: "slot", slot: "fixedContext" },
  ];

  const maxMedian = Math.max(0, ...data.start.map((row) => row.median));
  const startFields: readonly NativeTableColumn[] = [
    { key: "agent", label: "代理", grow: 1.8, help: COLUMN_HELP.agent },
    {
      key: "median",
      label: "Token 中位数",
      align: "right",
      grow: 1.8,
      help: "新会话第一步（在你的消息之前）提示 Token 的中位数。",
    },
    {
      key: "samples",
      label: "新会话数",
      align: "right",
      grow: 1.1,
      hideBelow: 300,
      help: "为该代理采样的新会话数。",
    },
  ];
  blocks.push({
    kind: "table",
    title: "会话启动成本",
    caption: "各代理首个请求 Token 的中位数",
    fields: startFields,
    rows: data.start.map((row) => ({
      key: row.agent,
      cells: [
        textCell(row.agent),
        {
          text: formatTokens(row.median),
          ...(maxMedian > 0
            ? {
                meter: Math.max(0, Math.min(1, row.median / maxMedian)),
                meterTone: "accent" as NativeTone,
              }
            : {}),
        },
        textCell(formatCount(row.samples)),
      ],
    })),
    ...(data.start.length === 0 ? { empty: "本期间没有新启动的会话" } : {}),
  });

  blocks.push({
    kind: "rows",
    title: "改进建议",
    caption: "打开一条建议，可查看受影响的条目与具体阈值",
    items: data.recommendations.map((row, index) => ({
      key: row.rule,
      title: `${index + 1}. ${row.figure}`,
      subtitle: `${row.advice}${row.setting === undefined ? "" : ` · 设置项 ${row.setting}`}`,
      help: row.advice,
      row: { kind: "recommendation", value: row.rule },
    })),
    ...(data.recommendations.length === 0 ? { empty: "该时间范围内没有明显问题" } : {}),
  });
  return { title: "tokens", blocks };
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

export function cacheChartBlocks(
  series: readonly CacheSeriesPoint[],
  options?: { summaryHit?: number | undefined; title?: string | undefined },
): NativeBlock[] {
  if (series.length <= 1) return [];
  const losses = series.reduce((sum, point) => sum + (point.loss ? 1 : 0), 0);
  // A per-step chart can have hundreds or thousands of columns: bucket adjacent
  // steps so every native bar keeps a readable width. The loss flag survives
  // on any bucket that contains a loss; the hit rate stays token-weighted.
  const bucket = chartBucketSize(series.length);
  const buckets: CacheSeriesPoint[] = [];
  const columns: NativeChartColumn[] = [];
  for (let start = 0; start < series.length; start += bucket) {
    const group = series.slice(start, start + bucket);
    const prompt = group.reduce((sum, point) => sum + point.prompt, 0);
    const cached = group.reduce((sum, point) => sum + point.cached, 0);
    const fresh = group.reduce((sum, point) => sum + point.fresh, 0);
    const write = group.reduce((sum, point) => sum + point.write, 0);
    const hit = prompt > 0 ? cached / prompt : undefined;
    const lossesInGroup = group.reduce((sum, point) => sum + (point.loss ? 1 : 0), 0);
    const point: CacheSeriesPoint = {
      at: group[0]!.at,
      prompt,
      cached,
      fresh,
      write,
      hit,
      loss: lossesInGroup > 0,
    };
    buckets.push(point);
    const span = group.length > 1 ? `#${start + 1}–#${start + group.length}` : `#${start + 1}`;
    const parts = [
      span,
      ...(group.length > 1 ? [`${count(group.length, "步")}`] : []),
      `命中 ${formatPercent(hit, 1)}`,
      `提示 ${formatTokens(prompt)}`,
      `缓存 ${formatTokens(cached)}`,
      `全新 ${formatTokens(fresh)}`,
      `写入 ${formatTokens(write)}`,
      ...(lossesInGroup > 0 ? [`⚠ ${lossesInGroup} 次缓存丢失`] : []),
    ];
    columns.push({
      label: parts.join(" · "),
      value: hit === undefined ? 0 : hit * 100,
      tone: hitViewTone(hit),
      ...(point.loss ? { loss: true } : {}),
    });
  }
  const middle = Math.floor(series.length / 2);
  const middleColumn = Math.floor(buckets.length / 2);
  const axis: NativeAxisLabel[] = [
    { index: 0, text: "#1" },
    ...(series.length > 2 ? [{ index: middleColumn, text: `#${middle + 1}` }] : []),
    { index: buckets.length - 1, text: `#${series.length}` },
  ];
  return [
    {
      kind: "chart",
      title: options?.title ?? "缓存命中率",
      caption: `每步${bucket > 1 ? ` · 每列 ${bucket} 步` : ""}${
        options?.summaryHit !== undefined ? ` · 整体 ${formatPercent(options.summaryHit, 1)}` : ""
      }`,
      help: "每步提示 Token 中的缓存占比（分组时按 Token 加权）。",
      columns,
      max: 100,
      axis,
      legend: [
        {
          label: "命中率",
          tone: "accent",
          help: "每步或每步组的缓存 / 提示 Token",
        },
        ...(losses > 0 ? [lossLegend()] : []),
      ],
      ...(losses > 0 ? { lossCount: losses, lossLabel: "次未命中" } : {}),
    },
  ];
}

export function cacheView(data: {
  drops: readonly CacheDropRow[];
  evidence: readonly TtlEvidenceRow[];
  gap?: GapReport | undefined;
  models?: readonly CacheModelRow[] | undefined;
  summary?: CacheStats | undefined;
  series?: readonly CacheSeriesPoint[] | undefined;
}): NativeView {
  const blocks: NativeBlock[] = [];
  if (data.summary !== undefined) {
    const summary = data.summary;
    const fresh = Math.max(0, summary.prompt - summary.cached - summary.cacheWrite);
    const segments = [
      {
        value: summary.cached,
        tone: "success" as NativeTone,
        help: `${formatTokens(summary.cached)} 缓存 · 占提示 ${formatPercent(summary.prompt > 0 ? summary.cached / summary.prompt : undefined, 1)}`,
      },
      {
        value: fresh,
        tone: "accent" as NativeTone,
        help: `${formatTokens(fresh)} 全新 · 占提示 ${formatPercent(summary.prompt > 0 ? fresh / summary.prompt : undefined, 1)}`,
      },
      {
        value: summary.cacheWrite,
        tone: "muted" as NativeTone,
        help: `${formatTokens(summary.cacheWrite)} 缓存写入 · 占提示 ${formatPercent(summary.prompt > 0 ? summary.cacheWrite / summary.prompt : undefined, 1)}`,
      },
    ].filter((segment) => segment.value > 0);
    blocks.push({
      kind: "composition",
      title: "缓存",
      ratio: summary.hit,
      ratioText: `缓存命中 ${formatPercent(summary.hit, 1)}`,
      ratioTone: hitViewTone(summary.hit),
      help: "该范围内的缓存、全新与缓存写入提示 Token。",
      segments,
      legend: [
        {
          label: `缓存 ${formatTokens(summary.cached)}`,
          tone: "success",
          help: PROMPT_LEGEND_HELP.cached,
        },
        { label: `全新 ${formatTokens(fresh)}`, tone: "accent", help: PROMPT_LEGEND_HELP.fresh },
        {
          label: `写入 ${formatTokens(summary.cacheWrite)}`,
          tone: "muted",
          help: PROMPT_LEGEND_HELP.write,
        },
      ],
    });
    const metrics: NativeMetric[] = [
      {
        label: "提示",
        text: formatTokens(summary.prompt),
        value: summary.prompt,
        help: "服务商看到的全部内容：缓存 + 全新 + 写入",
      },
      {
        label: "步数",
        text: formatCount(summary.steps),
        value: summary.steps,
        help: "该时间范围内记录的步骤数",
      },
    ];
    if (summary.hitP50 !== undefined) {
      metrics.push({
        label: "命中 p50",
        text: formatPercent(summary.hitP50),
        value: summary.hitP50,
        help: "每步缓存命中率的中位数：可发现分裂模式",
      });
    }
    blocks.push({ kind: "metrics", metrics });
  }
  if (data.series !== undefined && data.series.length > 1) {
    blocks.push(...cacheChartBlocks(data.series, { summaryHit: data.summary?.hit }));
  }

  const total = data.drops.reduce((sum, drop) => sum + drop.tokens, 0);
  const reasonFields: readonly NativeTableColumn[] = [
    {
      key: "reason",
      label: "原因",
      grow: 1.25,
      help: "服务商丢弃缓存提示 Token 的原因。",
    },
    {
      key: "events",
      label: "事件数",
      align: "right",
      grow: 0.8,
      help: "缓存丢失事件的次数。",
    },
    {
      key: "tokens",
      label: "Token",
      align: "right",
      grow: 1.05,
      help: "不再被缓存的提示 Token。",
    },
    {
      key: "share",
      label: "占比",
      align: "right",
      grow: 1.5,
      help: "占全部丢失缓存 Token 的比例。",
    },
  ];
  const reasonRows: NativeTableRow[] = [];
  if (data.drops.length > 0) {
    for (const reason of ["expired", "compaction", "unknown"] as const) {
      const group = data.drops.filter((drop) => drop.reason === reason);
      if (group.length === 0) continue;
      const tokens = group.reduce((sum, drop) => sum + drop.tokens, 0);
      const share = total > 0 ? tokens / total : undefined;
      const tone: NativeTone =
        reason === "expired" ? "warning" : reason === "compaction" ? "accent" : "muted";
      reasonRows.push({
        key: reason,
        cells: [
          { text: "", badge: lossBadge(reason), badgeTone: "warning" },
          textCell(formatCount(group.length)),
          textCell(formatTokens(tokens)),
          {
            text: formatPercent(share, 1),
            ...(share !== undefined
              ? { meter: Math.max(0, Math.min(1, share)), meterTone: tone }
              : {}),
          },
        ],
      });
    }
  }
  blocks.push({
    kind: "table",
    title: "复用丢失",
    caption: `${count(data.drops.length, "次事件")} · ${formatTokens(total)} Token`,
    help: "按原因分组的缓存丢失事件；Token 是不再被缓存的提示 Token。",
    ...(data.drops.length > 0 ? { badge: LOSS_BADGE, badgeTone: "warning" as NativeTone } : {}),
    fields: reasonFields,
    rows: reasonRows,
    ...(data.drops.length === 0 ? { empty: "无：整个空闲间隔内提示缓存都命中" } : {}),
  });

  if (data.models !== undefined && data.models.length > 0) {
    const reuseFields: readonly NativeTableColumn[] = [
      { key: "model", label: "模型", grow: 1.8, help: COLUMN_HELP.model },
      {
        key: "steps",
        label: "步数",
        align: "right",
        grow: 0.7,
        hideBelow: 360,
        help: COLUMN_HELP.steps,
      },
      {
        key: "prompt",
        label: "提示",
        align: "right",
        grow: 1,
        hideBelow: 340,
        help: COLUMN_HELP.prompt,
      },
      {
        key: "cached",
        label: "缓存",
        align: "right",
        grow: 1,
        hideBelow: 400,
        help: COLUMN_HELP.cached,
      },
      {
        key: "write",
        label: "写入",
        align: "right",
        grow: 0.8,
        hideBelow: 470,
        help: COLUMN_HELP.write,
      },
      { key: "hit", label: "命中", align: "right", grow: 1.35, help: COLUMN_HELP.hit },
      {
        key: "hitP50",
        label: "命中 p50",
        align: "right",
        grow: 1,
        hideBelow: 520,
        help: COLUMN_HELP.hitP50,
      },
    ];
    blocks.push({
      kind: "table",
      title: "按模型复用",
      caption: `${count(data.models.length, "个模型")} · 提示 Token 与缓存复用`,
      fields: reuseFields,
      rows: data.models.slice(0, 10).map((row) => ({
        key: modelKey(row.usage.modelID, row.usage.variant),
        cells: [
          textCell(modelLabel(row.usage.modelID, row.usage.variant)),
          textCell(formatCount(row.cache.steps)),
          textCell(formatTokens(row.cache.prompt)),
          textCell(formatTokens(row.cache.cached)),
          textCell(formatTokens(row.cache.cacheWrite)),
          hitTableCell(row.cache.hit),
          textCell(formatPercent(row.cache.hitP50)),
        ],
        row: {
          kind: "model",
          value: row.usage.modelID,
          ...(row.usage.variant !== undefined ? { variant: row.usage.variant } : {}),
        },
      })),
    });
  }

  if (data.gap !== undefined && data.gap.samples > 0) {
    const buckets = data.gap.buckets.filter((bucket) => bucket.samples > 0);
    const gapFields: readonly NativeTableColumn[] = [
      { key: "gap", label: "间隔", grow: 1.3, help: "相邻步骤之间的空闲间隔。" },
      {
        key: "pairs",
        label: "样本对",
        align: "right",
        grow: 0.8,
        hideBelow: 320,
        help: "该间隔分桶中观测到的步骤对。",
      },
      {
        key: "kept",
        label: "保留",
        align: "right",
        grow: 1.5,
        help: "空闲间隔后缓存复用仍然命中的比例。",
      },
      {
        key: "drops",
        label: "丢失",
        align: "right",
        grow: 0.75,
        hideBelow: 420,
        help: "缓存提示 Token 丢失的步骤对数。",
      },
      {
        key: "lost",
        label: "丢失量",
        align: "right",
        grow: 0.95,
        hideBelow: 480,
        help: "该间隔分桶中丢失的提示 Token。",
      },
    ];
    const anyDrops =
      buckets.some((bucket) => bucket.drops > 0) || data.gap.providers.some((row) => row.drops > 0);
    blocks.push({
      kind: "table",
      title: "缓存随空闲时间的存活",
      caption: "保留 = 空闲间隔后缓存复用仍命中",
      ...(anyDrops ? { badge: LOSS_BADGE, badgeTone: "warning" as NativeTone } : {}),
      fields: gapFields,
      rows: buckets.map((bucket) => ({
        key: bucket.label,
        cells: [
          textCell(bucket.label, bucket.drops > 0 ? "warning" : undefined),
          textCell(formatCount(bucket.samples)),
          keptTableCell(bucket.retainedRatio),
          textCell(formatCount(bucket.drops), bucket.drops > 0 ? "warning" : undefined),
          textCell(formatTokens(bucket.lostTokens)),
        ],
      })),
    });
    if (data.gap.providers.length > 1) {
      const providerFields: readonly NativeTableColumn[] = [
        { key: "provider", label: "服务商", grow: 1.6, help: COLUMN_HELP.provider },
        {
          key: "pairs",
          label: "样本对",
          align: "right",
          grow: 0.8,
          help: "该服务商观测到的步骤对。",
        },
        {
          key: "kept",
          label: "保留",
          align: "right",
          grow: 1.5,
          help: "空闲间隔后缓存复用仍然命中的比例。",
        },
        {
          key: "lost",
          label: "丢失量",
          align: "right",
          grow: 0.95,
          hideBelow: 400,
          help: "空闲间隔后丢失的提示 Token。",
        },
      ];
      blocks.push({
        kind: "table",
        title: "各服务商的复用保留",
        ...(data.gap.providers.some((row) => row.drops > 0)
          ? { badge: LOSS_BADGE, badgeTone: "warning" as NativeTone }
          : {}),
        fields: providerFields,
        rows: data.gap.providers.slice(0, 8).map((row) => ({
          key: row.provider,
          cells: [
            textCell(row.provider),
            textCell(formatCount(row.samples)),
            keptTableCell(row.retainedRatio),
            textCell(formatTokens(row.lostTokens)),
          ],
        })),
      });
    }
  }

  const ttlFields: readonly NativeTableColumn[] = [
    { key: "model", label: "模型", grow: 1.8, help: COLUMN_HELP.model },
    {
      key: "hits",
      label: "命中上限",
      align: "right",
      grow: 1.1,
      help: "复用仍命中的最长空闲间隔。",
    },
    {
      key: "drops",
      label: "丢失起点",
      align: "right",
      grow: 1.1,
      help: "复用开始丢失的最短空闲间隔。",
    },
    {
      key: "samples",
      label: "样本数",
      align: "right",
      grow: 0.8,
      hideBelow: 360,
      help: "这些边界背后的可比步骤对数。",
    },
  ];
  blocks.push({
    kind: "table",
    title: "观测到的缓存 TTL 边界",
    help: "观测到的缓存存活空闲时间边界：命中上限为最长命中间隔，丢失起点为最短丢失间隔。",
    fields: ttlFields,
    rows: data.evidence.slice(0, 10).map((row, index) => ({
      key: `${row.providerID}/${row.modelID}#${index}`,
      cells: [
        textCell(`${row.providerID}/${row.modelID}`),
        textCell(formatGap(row.maxHitGapMs)),
        textCell(formatGap(row.minDropGapMs)),
        textCell(formatCount(row.samples)),
      ],
    })),
    ...(data.evidence.length === 0 ? { empty: "暂无可比较的步骤对" } : {}),
  });

  if (data.drops.length > 0) {
    const lossFields: readonly NativeTableColumn[] = [
      { key: "when", label: "时间", grow: 0.9, help: "缓存丢失事件的时间。" },
      {
        key: "model",
        label: "服务商/模型",
        grow: 1.8,
        help: "丢失缓存提示 Token 的步骤所属的服务商与模型。",
      },
      {
        key: "tokens",
        label: "Token",
        align: "right",
        grow: 0.95,
        help: "不再被缓存的提示 Token。",
      },
      {
        key: "idle",
        label: "空闲",
        align: "right",
        grow: 0.85,
        hideBelow: 420,
        help: "距上一步的空闲间隔。",
      },
      {
        key: "reason",
        label: "原因",
        align: "right",
        grow: 1.3,
        help: "缓存丢失的原因：过期、压缩或未知。",
      },
    ];
    blocks.push({
      kind: "table",
      title: "最近丢失",
      help: "最近的缓存丢失事件，含丢失 Token 与空闲间隔。",
      badge: LOSS_BADGE,
      badgeTone: "warning",
      fields: lossFields,
      rows: [...data.drops]
        .sort((left, right) => right.at - left.at)
        .slice(0, 8)
        .map((drop, index) => {
          const warning = drop.reason === "expired";
          return {
            key: `${drop.sessionID}:${drop.messageID}#${index}`,
            cells: [
              textCell(new Date(drop.at).toLocaleTimeString("en-GB")),
              textCell(
                `${drop.providerID ?? ""}/${drop.modelID ?? ""}`,
                warning ? "warning" : undefined,
              ),
              textCell(`−${formatTokens(drop.tokens)}`),
              textCell(formatGap(drop.gapMs)),
              {
                text: "",
                badge: lossBadge(drop.reason),
                badgeTone: warning ? ("warning" as NativeTone) : ("muted" as NativeTone),
              },
            ],
          };
        }),
    });
  }
  return { title: "cache", blocks };
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export function periodsView(
  rows: readonly PeriodRow[],
  granularity: PeriodGranularity,
  limit = 40,
  estimates = true,
  totalSessions?: number,
): NativeView {
  const totals = rows.reduce(
    (sum, row) => {
      sum.steps += row.usage.steps;
      sum.sessions += row.sessions;
      sum.input += row.usage.input;
      sum.cached += row.usage.cached;
      sum.cacheWrite += row.usage.cacheWrite;
      sum.output += row.usage.output;
      sum.reasoning += row.usage.reasoning;
      sum.cost += row.usage.cost;
      sum.listCost += row.usage.listCost;
      return sum;
    },
    {
      steps: 0,
      sessions: 0,
      input: 0,
      cached: 0,
      cacheWrite: 0,
      output: 0,
      reasoning: 0,
      cost: 0,
      listCost: 0,
    },
  );
  const overall = usageBuckets(totals);
  const blocks: NativeBlock[] = [];
  const ordered = [...rows].sort((left, right) => left.at - right.at);
  if (ordered.length > 1) {
    const bucket = chartBucketSize(ordered.length);
    const columns: NativeChartColumn[] = [];
    for (let start = 0; start < ordered.length; start += bucket) {
      const group = ordered.slice(start, start + bucket);
      let cached = 0;
      let fresh = 0;
      let write = 0;
      let steps = 0;
      let sessions = 0;
      let cost = 0;
      let listCost = 0;
      for (const row of group) {
        const buckets = usageBuckets(row.usage);
        cached += buckets.cached;
        fresh += Math.max(0, buckets.input - buckets.cacheWrite);
        write += buckets.cacheWrite;
        steps += row.usage.steps;
        sessions += row.sessions;
        cost += row.usage.cost;
        listCost += row.usage.listCost;
      }
      const prompt = cached + fresh + write;
      const hit = prompt > 0 ? cached / prompt : undefined;
      const first = group[0]!.label;
      const last = group[group.length - 1]!.label;
      const range = group.length > 1 ? `${first} – ${last}` : first;
      const parts = [
        range,
        ...(group.length > 1 ? [count(group.length, "个周期")] : []),
        count(steps, "步"),
        ...(sessions > 0 ? [count(sessions, "个会话")] : []),
        `提示 ${formatTokens(prompt)}`,
        `命中 ${formatPercent(hit, 1)}`,
        `缓存 ${formatTokens(cached)}`,
        `全新 ${formatTokens(fresh)}`,
        `写入 ${formatTokens(write)}`,
        spendText({ cost, listCost }, estimates),
      ];
      columns.push({
        label: parts.join(" · "),
        segments: [
          {
            value: cached,
            tone: "success",
            help: `${formatTokens(cached)} 缓存 · 占提示 ${formatPercent(prompt > 0 ? cached / prompt : undefined, 1)}`,
          },
          {
            value: fresh,
            tone: "accent",
            help: `${formatTokens(fresh)} 全新 · 占提示 ${formatPercent(prompt > 0 ? fresh / prompt : undefined, 1)}`,
          },
          {
            value: write,
            tone: "muted",
            help: `${formatTokens(write)} 缓存写入 · 占提示 ${formatPercent(prompt > 0 ? write / prompt : undefined, 1)}`,
          },
        ],
      });
    }
    const middle = Math.floor(ordered.length / 2);
    const middleColumn = Math.floor(columns.length / 2);
    blocks.push({
      kind: "chart",
      title: "每周期 Token",
      caption: `缓存 / 全新 / 写入${bucket > 1 ? ` · 每列 ${bucket} 个周期` : ""}`,
      help: "每个周期的提示 Token，按缓存、全新与缓存写入拆分。",
      columns,
      axis: [
        { index: 0, text: ordered[0]!.label },
        ...(ordered.length > 2 ? [{ index: middleColumn, text: ordered[middle]!.label }] : []),
        { index: columns.length - 1, text: ordered[ordered.length - 1]!.label },
      ],
      legend: [
        { label: "缓存", tone: "success", help: PROMPT_LEGEND_HELP.cached },
        { label: "全新", tone: "accent", help: PROMPT_LEGEND_HELP.fresh },
        { label: "写入", tone: "muted", help: PROMPT_LEGEND_HELP.write },
      ],
    });
  }
  const share = (prompt: number): number | undefined =>
    overall.prompt > 0 ? prompt / overall.prompt : undefined;
  const periodFields: readonly NativeTableColumn[] = [
    { key: "period", label: "周期", grow: 1.4, help: "所选时间范围内的日历周期。" },
    {
      key: "steps",
      label: "步数",
      align: "right",
      grow: 0.75,
      help: "该周期内记录的步骤数。",
    },
    {
      key: "sessions",
      label: "会话",
      align: "right",
      grow: 0.7,
      hideBelow: 480,
      help: "该周期内有步骤的会话数。",
    },
    {
      key: "prompt",
      label: "提示",
      align: "right",
      grow: 0.95,
      hideBelow: 320,
      help: "服务商看到的全部内容：缓存 + 全新 + 写入。",
    },
    {
      key: "cached",
      label: "缓存",
      align: "right",
      grow: 0.95,
      hideBelow: 380,
      help: "从服务商提示词缓存读取的提示 Token。",
    },
    {
      key: "hit",
      label: "命中",
      align: "right",
      grow: 1.3,
      help: "缓存 / 提示，按该周期加权。",
    },
    {
      key: "out",
      label: "输出",
      align: "right",
      grow: 0.85,
      hideBelow: 460,
      help: "生成的全部内容：可见输出 + 推理。",
    },
    {
      key: "cost",
      label: "成本",
      align: "right",
      grow: 0.95,
      help: "是钱不是 Token：回合累计每一步；$0 不显示。",
    },
    {
      key: "share",
      label: "占比",
      align: "right",
      grow: 1.25,
      hideBelow: 420,
      help: "占该时间范围提示 Token 的比例。",
    },
  ];
  const rowFor = (
    key: string,
    label: string,
    steps: number,
    sessions: number,
    buckets: UsageBuckets,
    cost: string,
    drill?: PanelRow,
    emphasis = false,
  ): NativeTableRow => ({
    key,
    cells: [
      textCell(label),
      textCell(formatCount(steps)),
      textCell(formatCount(sessions)),
      textCell(formatTokens(buckets.prompt)),
      textCell(formatTokens(buckets.cached)),
      hitTableCell(buckets.hit),
      textCell(formatTokens(buckets.output)),
      textCell(cost),
      shareTableCell(share(buckets.prompt)),
    ],
    ...(drill !== undefined ? { row: drill } : {}),
    ...(emphasis ? { emphasis: true } : {}),
  });
  const newest = [...rows].sort((left, right) => right.at - left.at).slice(0, limit);
  const tableRows: NativeTableRow[] = newest.map((row) =>
    rowFor(
      row.key,
      row.label,
      row.steps,
      row.sessions,
      usageBuckets(row.usage),
      formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0),
      { kind: "period", value: row.key },
    ),
  );
  if (rows.length > 0) {
    tableRows.push(
      rowFor(
        "total",
        "合计",
        totals.steps,
        totalSessions ?? totals.sessions,
        overall,
        formatSpend(overall.cost, estimates ? overall.listCost : 0),
        undefined,
        true,
      ),
    );
  }
  blocks.push({
    kind: "table",
    title: "周期",
    caption: `${granularityLabel(granularity)} · ${count(rows.length, "个周期")} · ${count(totals.steps, "步")} · 命中 ${formatPercent(overall.hit)}`,
    fields: periodFields,
    rows: tableRows,
    ...(rows.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
    ...(rows.length > limit ? { more: `… 还有 ${count(rows.length - limit, "个周期")}` } : {}),
  });
  return { title: "periods", blocks };
}

// ---------------------------------------------------------------------------
// Latency
// ---------------------------------------------------------------------------

export function latencyView(
  report: LatencyReport,
  groups?: readonly LatencyGroupRow[] | undefined,
  limit = 12,
  estimates = true,
  groupTitle = "按分组",
): NativeView {
  const timeMax = Math.max(report.wall.p99 ?? 0, report.stream.p99 ?? 0, report.ttft.p99 ?? 0, 0);
  const rateMax = Math.max(report.tps.p99 ?? 0, report.requestTps.p99 ?? 0, 0);
  const metricFields: readonly NativeTableColumn[] = [
    { key: "metric", label: "指标", grow: 1.1, help: "延迟或吞吐指标。" },
    {
      key: "range",
      label: "p50 → p90 → p99",
      grow: 1.5,
      help: "分布条：深色 = p50 → p90，浅色尾部 = p90 → p99。",
    },
    { key: "p50", label: "p50", align: "right", grow: 0.9, help: "中位数（第 50 百分位）。" },
    { key: "p90", label: "p90", align: "right", grow: 0.9, help: "第 90 百分位。" },
    { key: "p99", label: "p99", align: "right", grow: 0.9, help: "第 99 百分位。" },
    {
      key: "n",
      label: "n",
      align: "right",
      grow: 0.7,
      hideBelow: 300,
      help: "这些百分位背后的步骤数。",
    },
  ];
  const metricRow = (
    key: string,
    label: string,
    stats: LatencyStats,
    format: (value: number | undefined) => string,
    max: number,
    tone: NativeTone,
    description: string,
  ): NativeTableRow => {
    const bandHelp = `p50 ${format(stats.p50)} · p90 ${format(stats.p90)} · p99 ${format(stats.p99)} · n ${formatCount(
      stats.count,
    )} · 条 = p50→p90 · 尾 = p90→p99`;
    return {
      key,
      cells: [
        { text: label, help: description },
        {
          text: "",
          band: { p50: stats.p50, p90: stats.p90, p99: stats.p99, max, tone },
          help: bandHelp,
        },
        textCell(format(stats.p50)),
        textCell(format(stats.p90)),
        textCell(format(stats.p99)),
        textCell(formatCount(stats.count)),
      ],
      help: description,
    };
  };
  const metricRows: NativeTableRow[] = [
    metricRow("wall", "耗时", report.wall, formatMs, timeMax, "accent", "请求发出 → 步骤完成。"),
    metricRow(
      "stream",
      "流式",
      report.stream,
      formatMs,
      timeMax,
      "accent",
      "请求发出 → 最后一个流式分块。",
    ),
    metricRow(
      "ttft",
      "ttft",
      report.ttft,
      formatMs,
      timeMax,
      "accent",
      "请求发出 → 首个流式 Token。",
    ),
    metricRow(
      "tps",
      "tps",
      report.tps,
      formatTps,
      rateMax,
      "success",
      "输出 + 推理 Token / 首 Token → 最后分块（OpenCode 口径）。",
    ),
    metricRow(
      "rtps",
      "rtps",
      report.requestTps,
      formatTps,
      rateMax,
      "success",
      "输出 + 推理 Token / 请求 → 最后分块（含 TTFT）。",
    ),
  ];
  const blocks: NativeBlock[] = [
    {
      kind: "table",
      title: "延迟",
      caption: "p50 / p90 / p99",
      help: "所选时间范围内已完成步骤的延迟与吞吐百分位。",
      fields: metricFields,
      rows: metricRows,
    },
    { kind: "text", text: "耗时 = 请求到步骤完成 · 流式 = 请求到最后分块" },
    {
      kind: "text",
      text: "ttft = 请求到首个 Token · tps = 首 Token 到最后分块 · rtps = 请求到最后分块",
    },
    { kind: "text", text: "条 = p50 → p90 · 尾 = p90 → p99" },
  ];
  if (report.wall.count === 0) blocks.push({ kind: "text", text: "该时间范围内没有已完成的步骤" });

  if (groups !== undefined && groups.length > 0) {
    const maxWall = Math.max(0, ...groups.map((row) => row.wall.p99 ?? 0));
    const groupFields: readonly NativeTableColumn[] = [
      { key: "group", label: "分组", grow: 1.6, help: "模型、服务商或代理分组。" },
      { key: "n", label: "n", align: "right", grow: 0.65, help: "该分组的步骤数。" },
      {
        key: "band",
        label: "耗时带",
        grow: 1.3,
        help: "耗时分布：深色 = p50 → p90，尾部 = p90 → p99。",
      },
      {
        key: "wallP50",
        label: "耗时 p50",
        align: "right",
        grow: 0.85,
        hideBelow: 500,
        help: "请求 → 步骤完成的中位数。",
      },
      {
        key: "wallP90",
        label: "耗时 p90",
        align: "right",
        grow: 0.85,
        hideBelow: 540,
        help: "请求 → 步骤完成的第 90 百分位。",
      },
      {
        key: "stream",
        label: "流式",
        align: "right",
        grow: 0.8,
        hideBelow: 460,
        help: "请求 → 最后流式分块的中位数。",
      },
      {
        key: "tpsP50",
        label: "tps p50",
        align: "right",
        grow: 0.85,
        hideBelow: 500,
        help: "首 Token 到最后分块每秒 Token 的中位数。",
      },
      {
        key: "tpsP90",
        label: "tps p90",
        align: "right",
        grow: 0.85,
        hideBelow: 580,
        help: "每秒 Token 的第 90 百分位。",
      },
      {
        key: "ttftP50",
        label: "ttft p50",
        align: "right",
        grow: 0.85,
        hideBelow: 460,
        help: "请求 → 首个流式 Token 的中位数。",
      },
      { key: "cost", label: "成本", align: "right", grow: 0.9, help: COLUMN_HELP.cost },
    ];
    const payload: NativeTableRow[] = groups.slice(0, limit).map((row) => ({
      key: row.key,
      cells: [
        textCell(row.label),
        textCell(formatCount(row.count)),
        {
          text: "",
          band: {
            p50: row.wall.p50,
            p90: row.wall.p90,
            p99: row.wall.p99,
            max: maxWall,
            tone: "accent",
          },
          help: `p50 ${formatMs(row.wall.p50)} · p90 ${formatMs(row.wall.p90)} · p99 ${formatMs(
            row.wall.p99,
          )} · n ${formatCount(row.count)} · 条 = p50→p90 · 尾 = p90→p99`,
        },
        textCell(formatMs(row.wall.p50)),
        textCell(formatMs(row.wall.p90)),
        textCell(formatMs(row.stream.p50)),
        textCell(formatTps(row.tps.p50)),
        textCell(formatTps(row.tps.p90)),
        textCell(formatMs(row.ttft.p50)),
        textCell(formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0)),
      ],
      ...(row.count < 5 ? { tone: "muted" as NativeTone } : {}),
      row: { kind: "model", value: row.key },
    }));
    blocks.push({
      kind: "table",
      title: groupTitle,
      caption: "n < 5 时变暗：样本太少不宜比较",
      help: "按分组展示的延迟与吞吐；步骤数少于 5 的分组会变暗。",
      fields: groupFields,
      rows: payload,
      ...(groups.length > limit
        ? { more: `… 还有 ${count(groups.length - limit, "个分组")}` }
        : {}),
    });
  }
  return { title: "latency", blocks };
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

const CONVERSATION_FIELDS: readonly NativeTableColumn[] = [
  { key: "title", label: "标题", grow: 1.8, help: "会话标题（根提示）。" },
  {
    key: "sess",
    label: "会话",
    align: "right",
    grow: 0.8,
    hideBelow: 380,
    help: "会话中的会话数，含子代理。",
  },
  {
    key: "tokens",
    label: "Token",
    align: "right",
    grow: 0.95,
    help: "计费 Token：提示 + 输出（含推理）。",
  },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.2,
    hideBelow: 360,
    help: "占该范围计费 Token 的比例。",
  },
  { key: "cost", label: "成本", align: "right", grow: 0.95, help: COLUMN_HELP.cost },
];

export function conversationRows(
  rows: readonly ConversationUsage[],
  options: { limit?: number | undefined; estimates?: boolean | undefined; totalTokens: number },
): NativeTableRow[] {
  const limit = options.limit ?? 5;
  const estimates = options.estimates !== false;
  return rows.slice(0, limit).map((row) => {
    const tokens = billedTokens(row.usage);
    const share = options.totalTokens > 0 ? tokens / options.totalTokens : undefined;
    const note = [basename(row.directory), row.agents.join(", ")]
      .filter((value) => value !== "")
      .join(" · ");
    return {
      key: row.rootID,
      cells: [
        textCell(titleOf(row.title)),
        textCell(
          row.subagents > 0
            ? `${row.sessions}（${row.subagents} 子代理）`
            : formatCount(row.sessions),
        ),
        textCell(formatTokens(tokens)),
        shareTableCell(share),
        textCell(spendText(row.usage, estimates)),
      ],
      ...(note !== "" ? { note } : {}),
      row: { kind: "conversation", value: row.rootID },
    };
  });
}

export function sessionsView(
  rows: readonly SessionUsage[],
  convs: readonly ConversationUsage[],
  options: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    totalTokens: number;
    rollup?:
      | { subagentSteps: number; subagentCost: number; subagentListCost?: number | undefined }
      | undefined;
  },
): NativeView {
  const limit = options.limit ?? 20;
  const estimates = options.estimates !== false;
  const totalTokens = rows.reduce((sum, row) => sum + billedTokens(row), 0);
  const byID = new Map(rows.map((row) => [row.sessionID, row]));
  const ordered = rows.filter((row) => row.parentID === undefined || !byID.has(row.parentID));
  const children = rows.filter((row) => row.parentID !== undefined && byID.has(row.parentID));
  const orderedAll = [...ordered, ...children];
  const sessionFields: readonly NativeTableColumn[] = [
    {
      key: "title",
      label: "标题",
      grow: 1.8,
      help: "会话标题；子代理会话用 ↳ 缩进。",
    },
    { key: "steps", label: "步数", align: "right", grow: 0.75, help: COLUMN_HELP.steps },
    {
      key: "prompt",
      label: "提示",
      align: "right",
      grow: 0.95,
      hideBelow: 330,
      help: COLUMN_HELP.prompt,
    },
    {
      key: "cached",
      label: "缓存",
      align: "right",
      grow: 0.95,
      hideBelow: 400,
      help: COLUMN_HELP.cached,
    },
    { key: "hit", label: "命中", align: "right", grow: 1.25, help: COLUMN_HELP.hit },
    {
      key: "out",
      label: "输出",
      align: "right",
      grow: 0.85,
      hideBelow: 480,
      help: COLUMN_HELP.out,
    },
    { key: "cost", label: "成本", align: "right", grow: 0.95, help: COLUMN_HELP.cost },
    {
      key: "share",
      label: "占比",
      align: "right",
      grow: 1.2,
      hideBelow: 420,
      help: "占该范围计费 Token 的比例。",
    },
  ];
  const tableRows: NativeTableRow[] = orderedAll.slice(0, limit).map((row) => {
    const child = row.parentID !== undefined && byID.has(row.parentID);
    const buckets = usageBuckets(row);
    const tokens = billedTokens(row);
    const share = totalTokens > 0 ? tokens / totalTokens : undefined;
    const details = [
      row.directory ?? "",
      row.models.length > 1 ? count(row.models.length, "个模型") : "",
      (row.otherCost ?? 0) > 0 ? `其他 ${formatCost(row.otherCost ?? 0)}` : "",
    ]
      .filter((value) => value !== "")
      .join(" · ");
    return {
      key: row.sessionID,
      cells: [
        textCell(`${child ? "↳ " : ""}${row.title ?? row.sessionID}`),
        textCell(formatCount(buckets.steps)),
        textCell(formatTokens(buckets.prompt)),
        textCell(formatTokens(buckets.cached)),
        hitTableCell(buckets.hit),
        textCell(formatTokens(buckets.output)),
        textCell(formatSpend(buckets.cost, estimates ? buckets.listCost : 0)),
        shareTableCell(share),
      ],
      ...(details !== "" ? { note: details } : {}),
      ...(child ? { tone: "muted" as NativeTone } : {}),
      row: { kind: "session", value: row.sessionID },
    };
  });
  const blocks: NativeBlock[] = [
    {
      kind: "table",
      title: "会话",
      caption: `${count(rows.length, "个会话")} · 提示 Token、缓存复用与花费`,
      fields: sessionFields,
      rows: tableRows,
      ...(rows.length === 0 ? { empty: "该时间范围内没有会话记录" } : {}),
      ...(rows.length > limit
        ? { more: `… 还有 ${count(rows.length - limit, "个会话")} · 缩小时间范围` }
        : {}),
    },
  ];
  if (options.rollup !== undefined && options.rollup.subagentSteps > 0) {
    const steps = rows.reduce((sum, row) => sum + row.steps, 0);
    blocks.push({
      kind: "text",
      text: `子代理 ${formatCount(options.rollup.subagentSteps)} 步（${formatPercent(
        steps > 0 ? options.rollup.subagentSteps / steps : undefined,
      )}）· ${formatSpend(options.rollup.subagentCost, estimates ? (options.rollup.subagentListCost ?? 0) : 0)}`,
    });
  }
  blocks.push({
    kind: "table",
    title: "最大的会话",
    caption: "按根提示分组 · 占计费 Token 的比例",
    fields: CONVERSATION_FIELDS,
    rows: conversationRows(convs, { limit: 5, estimates, totalTokens: options.totalTokens }),
    ...(convs.length === 0 ? { empty: "该时间范围内没有会话" } : {}),
    ...(convs.length > 5 ? { more: `… 还有 ${count(convs.length - 5, "个会话")}` } : {}),
  });
  return { title: "sessions", blocks };
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

export function dbView(data: {
  info: DbInfo;
  busy?: boolean | undefined;
  now: number;
  estimates?: boolean | undefined;
  maintenance: boolean;
}): NativeView {
  const size = (bytes: number): string => `${(bytes / 1_048_576).toFixed(1)} MB`;
  const info = data.info;
  const steps = info.tables.find((table) => table.name === "steps")?.rows ?? 0;
  const sessions = info.tables.find((table) => table.name === "sessions")?.rows ?? 0;
  const blocks: NativeBlock[] = [
    {
      kind: "kv",
      title: "数据库",
      help: "服务器上记录器使用的 SQLite 文件。",
      pairs: [
        { label: "路径", value: info.path, help: "SQLite 数据库文件路径。" },
        {
          label: "大小",
          value: `${size(info.bytes)}${info.walBytes === undefined ? "" : ` + ${size(info.walBytes)} wal`}`,
          help: "数据库文件大小，含预写日志（如存在）。",
        },
        { label: "Schema", value: `v${info.schemaVersion}`, help: "记录器 schema 版本。" },
        {
          label: "覆盖范围",
          value: `${
            info.firstAt === undefined ? "–" : new Date(info.firstAt).toLocaleDateString("en-GB")
          } → ${info.lastAt === undefined ? "–" : new Date(info.lastAt).toLocaleDateString("en-GB")}`,
          help: "数据库中第一条与最后一条记录步骤的日期。",
        },
      ],
    },
    {
      kind: "table",
      title: "包含的表",
      help: "本地 SQLite 数据库中每个表的行数。",
      fields: [
        { key: "table", label: "表", grow: 2, help: "表名。" },
        { key: "rows", label: "行数", align: "right", grow: 1, help: "表中存储的行数。" },
      ],
      rows: info.tables.map((table) => ({
        key: table.name,
        cells: [textCell(table.name), textCell(formatCount(table.rows))],
        ...(table.rows === 0 ? { tone: "muted" as NativeTone } : {}),
      })),
    },
    {
      kind: "table",
      title: "保留策略",
      caption: "各截止点的可清理历史",
      help: "每个保留截止点在清理时会删除的历史。",
      fields: [
        { key: "cutoff", label: "截止", grow: 1.3, help: "保留期限截止点。" },
        {
          key: "steps",
          label: "删除",
          align: "right",
          grow: 1.2,
          help: "清理会删除的早于截止点的步骤数。",
        },
        {
          key: "older",
          label: "早于",
          align: "right",
          grow: 1.3,
          hideBelow: 360,
          help: "截止点的日历日期。",
        },
      ],
      rows: info.removable.map((option) => ({
        key: String(option.days),
        cells: [
          textCell(`${option.days} 天`),
          textCell(formatCount(option.steps)),
          textCell(
            new Date(data.now - option.days * 24 * 60 * 60 * 1000).toLocaleDateString("en-GB"),
          ),
        ],
        ...(option.steps === 0 ? { tone: "muted" as NativeTone } : {}),
        ...(data.maintenance
          ? { row: { kind: "prune" as const, value: String(option.days) } }
          : {}),
      })),
      ...(info.removable.length === 0 ? { empty: "没有可用的保留截止点" } : {}),
    },
  ];
  if (data.busy === true) {
    blocks.push({
      kind: "callout",
      tone: "warning",
      text: "记录器正在写入：请稍后再试整理",
    });
  }
  if (!data.maintenance) {
    blocks.push({ kind: "text", text: "服务器策略已禁用数据库维护" });
    return { title: "db", blocks };
  }
  const priceDetail =
    data.estimates === false
      ? "官方定价估算已关闭"
      : info.schemaVersion < 10
        ? "记录器需先升级此数据库"
        : info.unpriced === 0
          ? "所有 $0 步骤都有价格"
          : `${formatCount(info.unpriced)} 个 $0 步骤缺少已知价格`;
  const priceTone: NativeTone = data.estimates !== false && info.unpriced > 0 ? "base" : "muted";
  blocks.push({
    kind: "rows",
    title: "维护",
    caption: "操作执行前会先确认",
    items: [
      {
        key: "backfill",
        title: "回填官方定价估算",
        subtitle: priceDetail,
        help: "用当前目录价格为 $0 步骤补齐缺失的官方定价估算。",
        tone: priceTone,
        row: { kind: "backfill", value: "prices" },
      },
      {
        key: "backfill-host",
        title: "从 OpenCode 数据库回填",
        subtitle: "代理、提示与工具大小，不含内容",
        help: "从 OpenCode 数据库导入代理名称与提示/工具大小；不复制任何提示或回复内容。",
        row: { kind: "backfillHost", value: "host" },
      },
      {
        key: "vacuum",
        title: "整理数据库",
        subtitle: "重写文件以回收已删除空间",
        help: "运行 SQLite VACUUM 回收已删除行占用的空间；需要记录器空闲。",
        row: { kind: "vacuum", value: "compact" },
      },
      {
        key: "wipe",
        title: "清空全部",
        subtitle: `${formatCount(steps)} 步 · ${formatCount(sessions)} 会话 · 不可撤销`,
        help: "删除所有记录的用量、提示、压缩与会话；不可撤销。",
        tone: steps === 0 && sessions === 0 ? "muted" : "warning",
        row: { kind: "wipe", value: "all" },
      },
    ],
  });
  return { title: "db", blocks };
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

export type TurnViewOptions = LineFormatOptions & {
  sessionTitles?: Map<string, string> | undefined;
  sort?: string | undefined;
};

function turnsOrderLabel(sort: string | undefined): string {
  if (sort === "cost") return "按成本";
  if (sort === "tokens") return "按 Token";
  return "最新在前";
}

function turnRow(turn: TurnUsage, options: TurnViewOptions): NativeRow {
  const labels: LineLabels = { ...DEFAULT_LABELS, ...options.labels };
  const fields: LineFields = { ...DEFAULT_FIELDS, ...options.fields };
  const estimates = options.estimates !== false;
  const display = displayTotals(options.turnTotals === "sum" ? turn.totals : turn.latest);
  const clock = turn.endAt !== undefined ? formatClock(turn.endAt).slice(0, 5) : "--:--";
  const provider = turn.providerID ?? "未知";
  let identity = provider;
  if (fields.model && turn.modelID !== undefined) identity += `/${turn.modelID}`;
  if (fields.variant && turn.variant !== undefined && turn.variant !== "")
    identity += ` ${turn.variant}`;
  const sessionTitle =
    options.sessionTitles === undefined
      ? undefined
      : (options.sessionTitles.get(turn.sessionID) ?? turn.sessionID);
  const title = sessionTitle === undefined ? identity : `${sessionTitle} · ${identity}`;
  const changed = [
    turn.providerChanged ? labels.providerChanged : undefined,
    turn.modelChanged ? labels.modelChanged : undefined,
  ].filter((value): value is string => value !== undefined);
  const subtitleParts: string[] = [];
  if (fields.clock) subtitleParts.push(clock);
  if (fields.turn && turn.steps > 0) subtitleParts.push(`${turn.steps} 步`);
  if (turn.durationMs !== undefined) subtitleParts.push(formatDuration(turn.durationMs));
  if (turn.finish !== undefined && turn.finish !== "") subtitleParts.push(turn.finish);
  subtitleParts.push(...changed);
  const cost = estimates
    ? (formatMoney(turn.totals.cost, turn.totals.listCost, labels.estimate) ??
      formatCost(turn.totals.cost))
    : formatCost(turn.totals.cost);
  const hit = display.prompt > 0 ? display.cached / display.prompt : undefined;
  const hitValue = hitStat(hit);
  const tokenStats: NativeStat[] = [
    hit !== undefined
      ? {
          ...hitValue,
          meterWidth: 76,
          width: 132,
          help: "该回合的缓存 / 提示",
        }
      : { ...hitValue, help: "该回合的缓存 / 提示" },
    {
      label: labels.input,
      text: `${formatTokens(display.input)}${display.prompt !== display.input ? ` (${formatTokens(display.prompt)})` : ""}`,
      width: 106,
      help: "未缓存部分：全新输入 + 缓存写入",
    },
    {
      label: labels.cached,
      text: formatTokens(display.cached),
      width: 78,
      help: "从服务商提示词缓存读取的提示",
    },
  ];
  if (display.cacheWrite > 0) {
    tokenStats.push({
      label: "写入",
      text: formatTokens(display.cacheWrite),
      width: 68,
      help: "输入的一部分：写入该缓存的提示",
    });
  }
  tokenStats.push({
    label: labels.output,
    text: formatTokens(display.output),
    width: 62,
    help: "可见输出 + 推理",
  });
  if (fields.reasoning && display.reasoning > 0) {
    tokenStats.push({
      label: labels.reasoning,
      text: formatTokens(display.reasoning),
      width: 92,
      help: "输出的一部分",
    });
  }
  const rateStats: NativeStat[] = [];
  if (turn.tps !== undefined) {
    rateStats.push({
      label: "tps",
      text: formatRateValue(turn.tps),
      width: 56,
      help: "输出+推理 / 首 Token → 最后分块（OpenCode 口径）",
    });
  }
  if (turn.requestTps !== undefined) {
    rateStats.push({
      label: "rtps",
      text: formatRateValue(turn.requestTps),
      width: 62,
      help: "输出+推理 / 请求 → 最后分块（含 TTFT）",
    });
  }
  if (turn.ttft !== undefined) {
    rateStats.push({
      label: "ttft",
      text: formatMs(turn.ttft),
      width: 62,
      help: "请求 → 首个流式 Token",
    });
  }
  if (fields.delta && turn.promptGapMs !== undefined) {
    rateStats.push({
      label: labels.delta,
      text: formatGap(turn.promptGapMs),
      width: 62,
      help: "上一回合到本回合之间的间隔",
    });
  }
  const statRows: NativeStat[][] = [tokenStats];
  if (rateStats.length > 0) statRows.push(rateStats);

  const drops = fields.cacheExpiry ? turn.drops : [];
  const dropped = drops.reduce((sum, drop) => sum + drop.tokens, 0);
  const gap = drops[0]?.gapMs;
  return {
    key: `${turn.sessionID}#${turn.promptAt ?? turn.endAt ?? 0}#${turn.endAt ?? 0}#${turn.steps}`,
    title,
    ...(subtitleParts.length > 0 ? { subtitle: subtitleParts.join(" · ") } : {}),
    ...(turn.drops.length > 0 || turn.providerChanged ? { tone: "warning" as NativeTone } : {}),
    ...(fields.cost
      ? {
          trailing: [
            {
              label: "成本",
              text: cost,
              help: "本回合每一步之和；$0 不显示",
            },
          ],
        }
      : {}),
    statRows,
    ...(drops.length > 0
      ? {
          loss: true,
          badge: lossBadge(labels.cacheExpired),
          badgeTone: "warning" as NativeTone,
          note: `−${formatTokens(dropped)}${drops.length > 1 ? ` ×${drops.length}` : ""}${
            gap === undefined ? "" : ` · 空闲 ${formatGap(gap)}`
          }`,
        }
      : {}),
    row: { kind: "turn", value: turn.sessionID },
  };
}

export function turnRows(rows: readonly TurnUsage[], options: TurnViewOptions = {}): NativeRow[] {
  return rows.map((turn, index) => {
    const built = turnRow(turn, options);
    // Session timestamps can repeat in tests: index keeps the key unique.
    return { ...built, key: `${built.key}#${index}` };
  });
}

function turnsChartBlock(rows: readonly TurnUsage[], estimates = true): NativeBlock | undefined {
  if (rows.length < 2) return undefined;
  const ordered = [...rows].sort(
    (left, right) => (left.endAt ?? left.promptAt ?? 0) - (right.endAt ?? right.promptAt ?? 0),
  );
  const losses = ordered.reduce((sum, turn) => sum + (turn.drops.length > 0 ? 1 : 0), 0);
  const bucket = chartBucketSize(ordered.length);
  const columns: NativeChartColumn[] = [];
  for (let start = 0; start < ordered.length; start += bucket) {
    const group = ordered.slice(start, start + bucket);
    let cached = 0;
    let fresh = 0;
    let write = 0;
    let cost = 0;
    let listCost = 0;
    let loss = false;
    let lossesInGroup = 0;
    for (const turn of group) {
      const display = displayTotals(turn.totals);
      cached += display.cached;
      fresh += Math.max(0, display.prompt - display.cached - display.cacheWrite);
      write += display.cacheWrite;
      cost += turn.totals.cost;
      listCost += turn.totals.listCost;
      if (turn.drops.length > 0) {
        loss = true;
        lossesInGroup += 1;
      }
    }
    const prompt = cached + fresh + write;
    const hit = prompt > 0 ? cached / prompt : undefined;
    const span = bucket > 1 ? `#${start + 1}–#${start + group.length}` : `#${start + 1}`;
    const firstTurn = group[0]!;
    const clock =
      firstTurn.endAt !== undefined ? formatClock(firstTurn.endAt).slice(0, 5) : "--:--";
    const parts = [
      span,
      ...(bucket > 1 ? [`${count(group.length, "个回合")}`] : [clock]),
      `提示 ${formatTokens(prompt)}`,
      `命中 ${formatPercent(hit, 1)}`,
      spendText({ cost, listCost }, estimates),
    ];
    if (lossesInGroup > 0) {
      parts.push(`⚠ ${lossesInGroup} 次缓存丢失`);
    }
    columns.push({
      label: parts.join(" · "),
      segments: [
        { value: cached, tone: "success" },
        { value: fresh, tone: "accent" },
        { value: write, tone: "muted" },
      ],
      ...(loss ? { loss: true } : {}),
    });
  }
  const middle = Math.floor(ordered.length / 2);
  const middleColumn = Math.floor(columns.length / 2);
  return {
    kind: "chart",
    title: "每回合 Token",
    caption: `${count(rows.length, "个回合")}${bucket > 1 ? ` · 每列 ${bucket} 个回合` : ""}`,
    help: "每回合的提示 Token，按缓存、全新与缓存写入拆分；成本与命中率见每列的提示。",
    columns,
    axis: [
      { index: 0, text: "#1" },
      ...(ordered.length > 2 ? [{ index: middleColumn, text: `#${middle + 1}` }] : []),
      { index: columns.length - 1, text: `#${ordered.length}` },
    ],
    legend: [
      { label: "缓存", tone: "success", help: PROMPT_LEGEND_HELP.cached },
      { label: "全新", tone: "accent", help: PROMPT_LEGEND_HELP.fresh },
      { label: "写入", tone: "muted", help: PROMPT_LEGEND_HELP.write },
      ...(losses > 0 ? [lossLegend()] : []),
    ],
    ...(losses > 0 ? { lossCount: losses, lossLabel: "次缓存丢失" } : {}),
  };
}

function turnRange(rows: readonly TurnUsage[]): { firstAt?: number; lastAt?: number } {
  let firstAt: number | undefined;
  let lastAt: number | undefined;
  for (const turn of rows) {
    const start = turn.promptAt ?? turn.endAt;
    const end = turn.endAt ?? turn.promptAt;
    if (start !== undefined) firstAt = firstAt === undefined ? start : Math.min(firstAt, start);
    if (end !== undefined) lastAt = lastAt === undefined ? end : Math.max(lastAt, end);
  }
  return {
    ...(firstAt !== undefined ? { firstAt } : {}),
    ...(lastAt !== undefined ? { lastAt } : {}),
  };
}

export function turnsView(rows: readonly TurnUsage[], options: TurnViewOptions = {}): NativeView {
  if (rows.length === 0) {
    return {
      title: "turns",
      blocks: [
        {
          kind: "rows",
          title: "回合",
          caption: "0 个回合",
          items: [],
          cards: true,
          empty: "该时间范围内没有已完成的回合",
        },
      ],
    };
  }
  const estimates = options.estimates !== false;
  const losses = rows.filter((turn) => turn.drops.length > 0).length;
  const totals = rows.reduce(
    (sum, turn) => {
      sum.steps += turn.totals.steps;
      sum.input += turn.totals.input;
      sum.cached += turn.totals.cached;
      sum.cacheWrite += turn.totals.cacheWrite;
      sum.output += turn.totals.output;
      sum.reasoning += turn.totals.reasoning;
      sum.cost += turn.totals.cost;
      sum.listCost += turn.totals.listCost;
      return sum;
    },
    { steps: 0, input: 0, cached: 0, cacheWrite: 0, output: 0, reasoning: 0, cost: 0, listCost: 0 },
  );
  const aggregate: ScopeUsage = { ...totals, ...turnRange(rows) };
  const blocks: NativeBlock[] = [
    {
      kind: "heading",
      title: "回合",
      caption: `${count(rows.length, "个回合")} · ${turnsOrderLabel(options.sort)}${losses > 0 ? ` · ${losses} 个存在缓存丢失` : ""}`,
    },
    ...scopeBlocks(aggregate, "session", estimates),
  ];
  const chart = turnsChartBlock(rows, estimates);
  if (chart !== undefined) blocks.push(chart);
  blocks.push({
    kind: "rows",
    items: turnRows(rows.slice(0, 60), options),
    cards: true,
    ...(rows.length > 60 ? { more: `… 还有 ${count(rows.length - 60, "个回合")}` } : {}),
  });
  return { title: "turns", blocks };
}

export function turnsInsightsView(
  usage: ScopeUsage,
  rows: readonly TurnUsage[],
  options: LineFormatOptions & { budget?: number | undefined } = {},
): NativeView {
  const estimates = options.estimates !== false;
  const losses = rows.filter((turn) => turn.drops.length > 0).length;
  const range = turnRange(rows);
  const scoped: ScopeUsage = {
    ...usage,
    ...(usage.firstAt === undefined && range.firstAt !== undefined
      ? { firstAt: range.firstAt }
      : {}),
    ...(usage.lastAt === undefined && range.lastAt !== undefined ? { lastAt: range.lastAt } : {}),
  };
  const [baseComposition, baseMetrics] = scopeBlocks(scoped, "session", estimates);
  const composition: NativeBlock =
    baseComposition.kind === "composition"
      ? {
          ...baseComposition,
          legend: [
            ...(baseComposition.legend ?? []),
            ...(losses > 0 ? [lossLegend(`${losses} 个显示回合存在缓存丢失`)] : []),
          ],
        }
      : baseComposition;
  const metrics: NativeBlock =
    baseMetrics.kind === "metrics"
      ? {
          ...baseMetrics,
          metrics: [
            ...baseMetrics.metrics,
            {
              label: "显示回合数",
              text: formatCount(rows.length),
              value: rows.length,
              help: "本面板显示的已完成回合数；在设置中调高 sidebarTurns 可显示更多",
            },
          ],
        }
      : baseMetrics;
  const blocks: NativeBlock[] = [composition, metrics];
  const chart = turnsChartBlock(rows, estimates);
  if (chart !== undefined) blocks.push(chart);
  if (rows.length === 0) {
    blocks.push({ kind: "rows", items: [], cards: true, empty: "还没有已完成的回合" });
  } else {
    blocks.push({ kind: "rows", items: turnRows(rows, options), cards: true });
  }
  return { title: "turns", blocks };
}

// ---------------------------------------------------------------------------
// Drill-down details
// ---------------------------------------------------------------------------

const PROVIDER_ROW_FIELDS: readonly NativeTableColumn[] = [
  { key: "model", label: "模型", grow: 1.55, help: COLUMN_HELP.model },
  { key: "provider", label: "服务商", grow: 1.05, help: COLUMN_HELP.provider },
  { key: "steps", label: "步数", align: "right", grow: 0.7, help: COLUMN_HELP.steps },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.2,
    hideBelow: 340,
    help: COLUMN_HELP.share,
  },
  {
    key: "prompt",
    label: "提示",
    align: "right",
    grow: 0.95,
    hideBelow: 360,
    help: COLUMN_HELP.prompt,
  },
  {
    key: "cached",
    label: "缓存",
    align: "right",
    grow: 0.95,
    hideBelow: 420,
    help: COLUMN_HELP.cached,
  },
  { key: "hit", label: "命中", align: "right", grow: 1.25, help: COLUMN_HELP.hit },
  {
    key: "tps",
    label: "tps p50",
    align: "right",
    grow: 0.85,
    hideBelow: 480,
    help: COLUMN_HELP.tps,
  },
  {
    key: "ttft",
    label: "ttft p50",
    align: "right",
    grow: 0.85,
    hideBelow: 520,
    help: COLUMN_HELP.ttft,
  },
  { key: "wall", label: "耗时", align: "right", grow: 0.8, hideBelow: 560, help: COLUMN_HELP.wall },
  { key: "cost", label: "成本", align: "right", grow: 0.95, help: COLUMN_HELP.cost },
];

function providerRowItems(
  rows: readonly ProviderRow[],
  limit: number,
  estimates: boolean,
): { rows: NativeTableRow[]; more?: string } {
  return {
    rows: rows.slice(0, limit).map((row, index) => ({
      key: `${modelKey(row.modelID, row.variant)}#${row.provider ?? "unknown"}#${index}`,
      cells: [
        textCell(modelLabel(row.modelID, row.variant)),
        textCell(row.provider ?? "–（未知）"),
        textCell(formatCount(row.usage.steps)),
        shareTableCell(row.share),
        textCell(formatTokens(row.cache.prompt)),
        textCell(formatTokens(row.cache.cached)),
        hitTableCell(row.cache.hit),
        textCell(formatTps(row.tps)),
        textCell(formatMs(row.ttft)),
        textCell(formatMs(row.wall)),
        textCell(formatSpend(row.usage.cost, estimates ? row.usage.listCost : 0)),
      ],
      ...(row.provider === undefined ? { tone: "muted" as NativeTone } : {}),
      row: {
        kind: "model",
        value: row.modelID,
        ...(row.variant !== undefined ? { variant: row.variant } : {}),
      },
    })),
    ...(rows.length > limit ? { more: `… 还有 ${count(rows.length - limit, "行")}` } : {}),
  };
}

export function providerRowsBlock(
  rows: readonly ProviderRow[],
  title: string,
  limit = 40,
  estimates = true,
): NativeBlock {
  const { rows: tableRows, more } = providerRowItems(rows, limit, estimates);
  return {
    kind: "table",
    title,
    fields: PROVIDER_ROW_FIELDS,
    rows: tableRows,
    ...(rows.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
    ...(more !== undefined ? { more } : {}),
  };
}

export function cacheStatsMetrics(stats: CacheStats): NativeMetric[] {
  const metrics: NativeMetric[] = [
    { label: "步数", text: formatCount(stats.steps), value: stats.steps, help: COLUMN_HELP.steps },
    {
      label: "输入",
      text: formatTokens(stats.prompt - stats.cached),
      value: stats.prompt - stats.cached,
      help: "未缓存部分：全新输入 + 缓存写入",
    },
    {
      label: "提示",
      text: formatTokens(stats.prompt),
      value: stats.prompt,
      help: COLUMN_HELP.prompt,
    },
    {
      label: "缓存",
      text: formatTokens(stats.cached),
      value: stats.cached,
      help: COLUMN_HELP.cached,
    },
    {
      label: "写入",
      text: formatTokens(stats.cacheWrite),
      value: stats.cacheWrite,
      help: COLUMN_HELP.write,
    },
    { label: "命中", text: formatPercent(stats.hit), help: COLUMN_HELP.hit },
    { label: "p50", text: formatPercent(stats.hitP50), help: COLUMN_HELP.hitP50 },
  ];
  return metrics;
}

export function modelDetailView(
  title: string,
  stats: CacheStats,
  blocks: readonly NativeBlock[],
): NativeView {
  return {
    title,
    blocks: [{ kind: "metrics", title: "缓存复用", metrics: cacheStatsMetrics(stats) }, ...blocks],
  };
}

export function sessionTurnsDetailView(
  title: string,
  rows: readonly TurnUsage[],
  options: TurnViewOptions = {},
  more?: string | undefined,
): NativeView {
  const losses = rows.filter((turn) => turn.drops.length > 0).length;
  return {
    title,
    blocks: [
      {
        kind: "rows",
        title: "回合",
        caption: `${count(rows.length, "个回合")} · 最新在前${losses > 0 ? ` · ${count(losses, "个回合")}存在缓存丢失` : ""}`,
        items: turnRows(rows, options),
        cards: true,
        ...(more !== undefined ? { more } : {}),
        ...(rows.length === 0 ? { empty: "该时间范围内没有已完成的回合" } : {}),
      },
    ],
  };
}

export function periodDetailView(
  title: string,
  data: {
    steps: number;
    series: readonly CacheSeriesPoint[];
    providers: readonly ProviderSummary[];
    estimates?: boolean | undefined;
  },
): NativeView {
  const estimates = data.estimates !== false;
  const providerRows = providerSummaryRows(data.providers, 40, estimates);
  const blocks: NativeBlock[] = [
    {
      kind: "metrics",
      metrics: [
        {
          label: "步数",
          text: formatCount(data.steps),
          value: data.steps,
          help: COLUMN_HELP.steps,
        },
      ],
    },
    ...cacheChartBlocks(data.series),
    {
      kind: "table",
      title: "服务商",
      fields: PROVIDER_FIELDS,
      rows: providerRows.rows,
      ...(providerRows.more !== undefined ? { more: providerRows.more } : {}),
      ...(data.providers.length === 0 ? { empty: "该时间范围内没有用量记录" } : {}),
    },
  ];
  return { title, blocks };
}
