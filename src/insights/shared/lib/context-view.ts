import { formatTokens } from "./core.js";
import {
  CONTEXT_SESSION_KEYS,
  CONTEXT_SETUP_KEYS,
  FIXED_CONTEXT_ROW_KEYS,
  FIXED_CONTEXT_ROW_NAMES,
  aggregateFixedContext,
  contextCacheHitOf,
  fixedContextCategoryTone,
  fixedContextRowExplanation,
  type ContextGrowthRow,
  type FixedContextMeasurement,
  type FixedContextName,
  type FixedContextRowKey,
  type FixedContextState,
  type FixedContextTable,
  type FixedContextTableRow,
} from "./fixed-context.js";
import { count, formatCount, formatPercent } from "./panel-data.js";
import {
  nativeTone,
  type NativeBlock,
  type NativeChartColumn,
  type NativeMetric,
  type NativePair,
  type NativeSegment,
  type NativeTableCell,
  type NativeTableColumn,
  type NativeTableRow,
  type NativeTone,
  type NativeView,
} from "./view-model.js";

const ITEM_LIMIT = 120;

function categoryTone(key: FixedContextRowKey): NativeTone {
  return nativeTone(fixedContextCategoryTone(key));
}

function meterToneOf(key: FixedContextRowKey): NativeTone {
  const tone = categoryTone(key);
  return tone === "muted" || tone === "base" ? "accent" : tone;
}

const CONTEXT_FIELDS: readonly NativeTableColumn[] = [
  { key: "part", label: "部分", grow: 1.75, help: "固定上下文类别。" },
  {
    key: "perRequest",
    label: "每请求",
    align: "right",
    grow: 1.2,
    help: "你的消息发出前每次请求都携带的 Token。",
  },
  {
    key: "inPeriod",
    label: "期间内",
    align: "right",
    grow: 1.35,
    help: "期间内发送的 Token：每请求量 × 覆盖步数。",
  },
  {
    key: "reread",
    label: "重读",
    align: "right",
    grow: 1.2,
    help: "被同一链路后续步骤重读的新增（≈）。",
  },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.55,
    help: "占固定上下文总量的比例。",
  },
];

const LIVE_ITEM_FIELDS: readonly NativeTableColumn[] = [
  { key: "item", label: "条目", grow: 2, help: "主机为该类别报告的条目。" },
  {
    key: "primary",
    label: "Token",
    align: "right",
    grow: 1.05,
    help: "主机归因到该条目的 Token。",
  },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.4,
    help: "占该类别 Token 的比例。",
  },
  {
    key: "ref",
    label: "引用",
    grow: 1.15,
    hideBelow: 430,
    help: "主机报告的来源引用。",
  },
];

const SETUP_ITEM_FIELDS: readonly NativeTableColumn[] = [
  {
    key: "item",
    label: "条目",
    grow: 2,
    help: "每次请求都携带的固定前缀中的条目。",
  },
  {
    key: "primary",
    label: "每请求",
    align: "right",
    grow: 1.25,
    help: "该条目给每次请求增加的 Token。",
  },
  {
    key: "inPeriod",
    label: "期间内",
    align: "right",
    grow: 1.15,
    help: "该条目在期间内发送的 Token。",
  },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.4,
    help: "占固定上下文总量的比例。",
  },
  {
    key: "ref",
    label: "引用",
    grow: 1.1,
    hideBelow: 520,
    help: "主机报告的来源引用。",
  },
];

function shareCell(share: number | undefined, tone: NativeTone, digits = 0): NativeTableCell {
  return {
    text: formatPercent(share, digits),
    ...(share !== undefined ? { meter: Math.max(0, Math.min(1, share)), meterTone: tone } : {}),
  };
}

function contextTableRow(
  key: FixedContextRowKey,
  entry: { perRequest: string; inPeriod: string; reread: string; share: number | undefined },
): NativeTableRow {
  return {
    key,
    cells: [
      { text: FIXED_CONTEXT_ROW_NAMES[key], swatch: categoryTone(key) },
      { text: entry.perRequest },
      { text: entry.inPeriod },
      { text: entry.reread },
      shareCell(entry.share, meterToneOf(key), 0),
    ],
    row: { kind: "fixedContextRow", value: key },
  };
}

function growthMapOf(
  rows: readonly ContextGrowthRow[] | undefined,
): Map<FixedContextRowKey, ContextGrowthRow> {
  const map = new Map<FixedContextRowKey, ContextGrowthRow>();
  for (const entry of rows ?? []) {
    const current = map.get(entry.category);
    if (current === undefined) map.set(entry.category, { ...entry });
    else {
      current.count += entry.count;
      current.entered += entry.entered;
      current.reread += entry.reread;
    }
  }
  return map;
}

function measuredOf(session: FixedContextMeasurement): number {
  return (
    session.window?.measured ??
    FIXED_CONTEXT_ROW_KEYS.reduce((sum, key) => sum + (session.rows[key] ?? 0), 0)
  );
}

function liveCategoryRows(
  session: FixedContextMeasurement,
  growth: ReadonlyMap<FixedContextRowKey, ContextGrowthRow>,
  setupRows: ReadonlyMap<FixedContextRowKey, FixedContextTableRow>,
  table: FixedContextTable | undefined,
): { sessionItems: NativeTableRow[]; setupItems: NativeTableRow[] } {
  const measured = measuredOf(session);
  const sessionItems: NativeTableRow[] = [];
  for (const key of CONTEXT_SESSION_KEYS) {
    const live = session.rows[key] ?? 0;
    const entry = growth.get(key);
    const grew = entry?.entered ?? 0;
    const reread = entry?.reread ?? 0;
    if (live <= 0 && grew <= 0 && reread <= 0) continue;
    const share = measured > 0 && live > 0 ? live / measured : undefined;
    sessionItems.push(
      contextTableRow(key, {
        perRequest: live > 0 ? formatTokens(live) : "–",
        inPeriod: grew > 0 ? `≈${formatTokens(grew)}` : "–",
        reread: reread > 0 ? `≈${formatTokens(reread)}` : "–",
        share,
      }),
    );
  }
  const setupKeys = new Set<FixedContextRowKey>([
    ...setupRows.keys(),
    ...CONTEXT_SETUP_KEYS.filter(
      (key) =>
        (session.rows[key] ?? 0) > 0 ||
        (growth.get(key)?.entered ?? 0) > 0 ||
        (growth.get(key)?.reread ?? 0) > 0,
    ),
  ]);
  const setupItems: NativeTableRow[] = [];
  for (const key of CONTEXT_SETUP_KEYS) {
    if (!setupKeys.has(key)) continue;
    const entry = setupRows.get(key);
    const live = session.rows[key] ?? 0;
    const growthEntry = growth.get(key);
    const grew = growthEntry?.entered ?? 0;
    const reread = growthEntry?.reread ?? 0;
    const perRequest = entry !== undefined ? entry.perRequest : live;
    const inPeriod = (entry?.inPeriod ?? 0) + grew;
    const estimated =
      entry !== undefined ? table?.estimated === true : session.promptSource !== "live";
    const mark = estimated ? "≈" : "";
    const share = measured > 0 ? perRequest / measured : entry?.share;
    setupItems.push(
      contextTableRow(key, {
        perRequest: perRequest > 0 ? `${mark}${formatTokens(perRequest)}` : "–",
        inPeriod:
          inPeriod > 0 ? `${grew > 0 || estimated ? "≈" : ""}${formatTokens(inPeriod)}` : "–",
        reread: reread > 0 ? `≈${formatTokens(reread)}` : "–",
        share,
      }),
    );
  }
  return { sessionItems, setupItems };
}

function aggregateSetupRows(
  table: FixedContextTable,
  growth: ReadonlyMap<FixedContextRowKey, ContextGrowthRow>,
): NativeTableRow[] {
  const mark = table.estimated ? "≈" : "";
  return table.rows.map((row) => {
    const growthEntry = growth.get(row.key);
    const reread = growthEntry?.reread ?? 0;
    return contextTableRow(row.key, {
      perRequest: `${mark}${formatTokens(row.perRequest)}`,
      inPeriod: `${mark}${formatTokens(row.inPeriod + (growthEntry?.entered ?? 0))}`,
      reread: reread > 0 ? `≈${formatTokens(reread)}` : "–",
      share: row.share,
    });
  });
}

function itemTableRows(
  items: readonly FixedContextName[],
  mode: "live" | "setup",
  coveredSteps: number,
  inPeriod: number,
  mark: string,
): NativeTableRow[] {
  const total = items.reduce((sum, item) => sum + item.tokens, 0);
  return items.slice(0, ITEM_LIMIT).map((item, index) => {
    const perRequest = coveredSteps > 0 ? item.tokens / coveredSteps : item.tokens;
    const share =
      inPeriod > 0 ? item.tokens / inPeriod : total > 0 ? item.tokens / total : undefined;
    const ref = [item.refKind, item.toolName ?? item.refSource]
      .filter((value) => value !== undefined && value !== "")
      .join(" ");
    const cells: NativeTableCell[] =
      mode === "live"
        ? [
            { text: item.label },
            { text: `${formatTokens(item.tokens)}${mark}` },
            shareCell(share, "accent", 1),
            { text: ref },
          ]
        : [
            { text: item.label },
            { text: `${formatTokens(perRequest)}${mark}` },
            { text: `${formatTokens(item.tokens)}${mark}` },
            shareCell(share, "accent", 1),
            { text: ref },
          ];
    return { key: `${item.label}#${index}`, cells };
  });
}

function percentOf(ratio: number | undefined): string {
  return formatPercent(ratio, 0);
}

/** Native blocks for the merged Context section (live snapshot + Setup & rules + growth). */
export function contextBlocks(state: FixedContextState): NativeBlock[] {
  const { measurements, sessionMeasurement: session } = state;
  if (session === undefined && measurements.length === 0) {
    if (state.loading) {
      return [
        { kind: "table", title: "上下文", fields: CONTEXT_FIELDS, rows: [], empty: "测量中…" },
      ];
    }
    if (state.totalSteps === 0) {
      return [
        {
          kind: "table",
          title: "上下文",
          fields: CONTEXT_FIELDS,
          rows: [],
          empty: "本期间没有步骤",
        },
      ];
    }
    if (state.error !== undefined && state.error !== "") {
      return [
        {
          kind: "table",
          title: "上下文",
          fields: CONTEXT_FIELDS,
          rows: [],
          empty: `固定上下文不可用：${state.error}`,
        },
      ];
    }
    if (state.unavailable) {
      return [
        {
          kind: "table",
          title: "上下文",
          fields: CONTEXT_FIELDS,
          rows: [],
          empty: "当前版本的 OpenCode 不支持此功能",
        },
      ];
    }
    return [
      {
        kind: "table",
        title: "上下文",
        fields: CONTEXT_FIELDS,
        rows: [],
        empty: "无法测量固定上下文",
      },
    ];
  }

  const growthMap = growthMapOf(state.growth);
  const table =
    measurements.length > 0
      ? aggregateFixedContext(measurements, state.totalSteps)
      : session !== undefined
        ? aggregateFixedContext([session], state.totalSteps || session.steps || 1)
        : undefined;
  const measured = session !== undefined ? measuredOf(session) : undefined;
  const limit = session?.window?.limit;
  const blocks: NativeBlock[] = [];

  if (session !== undefined) {
    const cacheHit = contextCacheHitOf(session);
    const percent = limit !== undefined && limit > 0 ? (measured ?? 0) / limit : undefined;
    const ratioTone: NativeTone = percent !== undefined && percent >= 0.9 ? "warning" : "base";
    const capacity = limit !== undefined && limit > 0 ? limit : (measured ?? 0);
    const segments: NativeSegment[] = FIXED_CONTEXT_ROW_KEYS.map((key) => {
      const value = session.rows[key] ?? 0;
      const share = measured !== undefined && measured > 0 ? value / measured : undefined;
      return {
        value,
        tone: categoryTone(key),
        help: `${FIXED_CONTEXT_ROW_NAMES[key]} · ${formatTokens(value)} · 占实时上下文 ${formatPercent(share, 0)}`,
      };
    }).filter((segment) => segment.value > 0);
    const unused = Math.max(0, capacity - (measured ?? 0));
    if (unused > 0 && segments.length > 0) {
      segments.push({
        value: unused,
        tone: "muted",
        help: `窗口剩余容量 · ${formatTokens(unused)}`,
      });
    }
    blocks.push({
      kind: "composition",
      title: "实时上下文",
      ratio: percent,
      ratioText:
        percent !== undefined
          ? `占窗口 ${percentOf(percent)} · ${formatTokens(measured ?? 0)} / ${formatTokens(limit ?? 0)}`
          : `${formatTokens(measured ?? 0)} Token`,
      ratioTone,
      help: "实时上下文快照：固定上下文类别加上窗口剩余容量。",
      segments,
      ...(cacheHit !== undefined
        ? {
            legend: [
              {
                label: `缓存命中 ${formatPercent(cacheHit, 2)}`,
                tone: cacheHit >= 0.85 ? "success" : "warning",
                help: "缓存读取的提示 Token / 实时快照的整个提示",
              },
            ],
          }
        : {}),
    });
    const meta: NativePair[] = [];
    if (session.window?.compactionTrigger !== undefined) {
      meta.push({
        label: "压缩阈值",
        value: formatTokens(session.window.compactionTrigger),
        help: "触发上下文压缩的上下文窗口阈值",
      });
    }
    if (session.window?.reserve !== undefined) {
      meta.push({
        label: "预留",
        value: formatTokens(session.window.reserve),
        help: "压缩前在窗口中预留的 Token",
      });
    }
    if (session.compactionCount !== undefined || session.compacted !== undefined) {
      meta.push({
        label: "已压缩",
        value: `${formatCount(session.compactionCount ?? 0)} 次`,
        help: "主机压缩本会话上下文的次数",
      });
    }
    if (
      session.estimatedTotal !== undefined &&
      Math.abs(session.estimatedTotal - (measured ?? 0)) > 1
    ) {
      meta.push({
        label: "合计",
        value: `≈ ${formatTokens(session.estimatedTotal)}`,
        help: "主机估算的提示 Token 总量（可能与实测明细不一致）",
      });
    }
    if (session.window?.lastOutput !== undefined) {
      meta.push({
        label: "上次输出",
        value: formatTokens(session.window.lastOutput),
        help: "最后一步的可见输出 Token",
      });
    }
    if (session.window?.lastReasoning !== undefined) {
      meta.push({
        label: "上次思考",
        value: formatTokens(session.window.lastReasoning),
        help: "最后一步的推理 Token",
      });
    }
    if (session.throughSeq !== undefined) {
      meta.push({
        label: "覆盖至",
        value: `#${session.throughSeq}`,
        help: "本次测量包含的最后一个步骤序号",
      });
    }
    if (session.cache?.misses !== undefined) {
      meta.push({
        label: "缓存未命中",
        value: formatCount(session.cache.misses),
        help: "主机为该会话报告的缓存未命中次数",
      });
    }
    if (session.media !== undefined) {
      meta.push({
        label: "媒体",
        value: `${formatCount(session.media.count)} 个 · ${(session.media.bytes / 1024).toFixed(1)} KB`,
        help: "包含在实时上下文中的图片与附件",
      });
    }
    if (session.window?.model !== undefined) {
      meta.push({
        label: "模型",
        value: session.window.model,
        help: "产生所测上下文的模型",
      });
    }
    if (meta.length > 0) {
      blocks.push({ kind: "kv", pairs: meta, help: "主机报告的实时上下文元数据。" });
    }
  }

  if (state.loading) blocks.push({ kind: "text", text: "刷新中…" });
  if (state.error !== undefined && state.error !== "") {
    blocks.push({ kind: "callout", tone: "warning", text: `部分样本失败：${state.error}` });
  }
  if (state.unavailable && measurements.length === 0 && session === undefined) {
    blocks.push({
      kind: "text",
      text: "当前版本的 OpenCode 不支持此功能",
      tone: "warning",
    });
  }
  if (state.growthTruncated === true) {
    blocks.push({
      kind: "text",
      text: "本时间范围的注入/重读归因已被截断",
      tone: "warning",
    });
  }

  if (session !== undefined) {
    const { sessionItems, setupItems } = liveCategoryRows(
      session,
      growthMap,
      new Map((table?.rows ?? []).map((row) => [row.key, row])),
      table,
    );
    if (sessionItems.length > 0)
      blocks.push({ kind: "table", title: "上下文", fields: CONTEXT_FIELDS, rows: sessionItems });
    if (setupItems.length > 0) {
      blocks.push({
        kind: "table",
        title: "启动前缀与规则",
        fields: CONTEXT_FIELDS,
        rows: setupItems,
      });
    }
  } else if (table !== undefined && table.rows.length > 0) {
    blocks.push({
      kind: "table",
      title: "启动前缀与规则",
      fields: CONTEXT_FIELDS,
      rows: aggregateSetupRows(table, growthMap),
    });
  }

  if (session?.stepsDetail !== undefined && session.stepsDetail.length > 1) {
    const steps = session.stepsDetail;
    const positive = steps.map((step) => Math.max(0, step.delta));
    const maxDelta = Math.max(...positive);
    const useDelta = maxDelta > 0;
    const bucket = steps.length > 28 ? Math.ceil(steps.length / 28) : 1;
    const columns: NativeChartColumn[] = [];
    for (let start = 0; start < steps.length; start += bucket) {
      const group = steps.slice(start, start + bucket);
      let total = 0;
      let primary: FixedContextRowKey | undefined;
      let primaryLabel: string | undefined;
      for (let offset = 0; offset < group.length; offset += 1) {
        const step = group[offset]!;
        total += useDelta ? positive[start + offset]! : Math.max(0, step.prompt);
        if (primary === undefined && step.primary !== undefined) {
          primary = step.primary;
          primaryLabel = step.label ?? FIXED_CONTEXT_ROW_NAMES[step.primary];
        }
      }
      const firstSeq = group[0]!.seq ?? start + 1;
      const lastSeq = group[group.length - 1]!.seq ?? start + group.length;
      const span = group.length > 1 ? `#${firstSeq}–#${lastSeq}` : `#${firstSeq}`;
      const parts = [
        span,
        ...(group.length > 1 ? [count(group.length, "步")] : []),
        useDelta ? `新增 +${formatTokens(total)}` : `上下文 ${formatTokens(total)}`,
        ...(primaryLabel !== undefined ? [`主要来源 ${primaryLabel}`] : []),
      ];
      const detail = parts.join(" · ");
      columns.push({
        label: detail,
        segments: [
          {
            value: total,
            tone: primary !== undefined ? categoryTone(primary) : "accent",
            help: detail,
          },
        ],
      });
    }
    const first = steps[0]!.seq;
    const last = steps[steps.length - 1]!.seq;
    const middleStep = steps[Math.floor(steps.length / 2)]!;
    blocks.push({
      kind: "chart",
      title: "逐时新增",
      caption: `${count(steps.length, "步")}${useDelta && maxDelta > 0 ? ` · 峰值 +${formatTokens(maxDelta)}` : ""}`,
      help: useDelta
        ? "步骤之间新增的上下文，按主要增长条目着色。"
        : "会话各步骤的上下文提示大小。",
      columns,
      axis: [
        { index: 0, text: first !== undefined ? `#${first}` : "#1" },
        ...(steps.length > 2
          ? [
              {
                index: Math.floor(columns.length / 2),
                text: middleStep.seq !== undefined ? `#${middleStep.seq}` : "",
              },
            ]
          : []),
        { index: columns.length - 1, text: last !== undefined ? `#${last}` : `#${steps.length}` },
      ],
    });
  }

  if (table !== undefined && measurements.length > 0) {
    const coverage = table.totalSteps > 0 ? table.coveredSteps / table.totalSteps : 0;
    const metrics: NativeMetric[] = [
      {
        label: "代理数",
        text: count(table.agents, "个代理"),
        value: table.agents,
        help: "该时间范围内采样的代理。",
      },
      {
        label: "覆盖率",
        text: formatPercent(coverage, 0),
        value: coverage,
        help: "测量样本覆盖的范围内步骤占比。",
      },
      {
        label: "每请求",
        text: `≈ ${formatTokens(table.perRequest)}${table.estimated ? "（估算）" : ""}`,
        value: table.perRequest,
        help: "你的消息发出前每次请求携带的 Token",
      },
    ];
    blocks.push({ kind: "metrics", title: "启动前缀样本", metrics });
    if (session === undefined && table.window !== undefined && table.window.limit > 0) {
      const trigger =
        table.window.compactionTrigger !== undefined
          ? ` · 压缩阈值 ${formatTokens(table.window.compactionTrigger)}`
          : "";
      blocks.push({
        kind: "kv",
        pairs: [
          {
            label: "上下文窗口",
            value: `${formatTokens(table.window.measured)} / ${formatTokens(table.window.limit)}${trigger}`,
            help: "实测固定前缀 / 模型上下文窗口，主机报告时附压缩阈值。",
          },
        ],
        help: "主机报告的上下文窗口。",
      });
    }
  }
  if (state.growth !== undefined && state.growth.length > 0) {
    blocks.push({
      kind: "text",
      text: "期间内 ≈ = 步骤间新增（按条目大小分摊）；重读 ≈ = 后续步骤重发的部分；启动前缀 = 固定前缀 × 步数",
    });
  }
  if (table?.estimated === true || session?.promptSource === "estimated") {
    blocks.push({
      kind: "text",
      text: "≈ 主机报告的是估算的提示构成，或启动前缀按权重分摊",
    });
  }
  if (state.loading) blocks.push({ kind: "text", text: "测量中…" });
  if (state.error !== undefined && state.error !== "" && measurements.length > 0) {
    blocks.push({ kind: "callout", tone: "warning", text: `部分样本失败：${state.error}` });
  }
  if ((table?.rows.length ?? 0) === 0 && session === undefined) {
    blocks.push({ kind: "text", text: "样本中没有主机报告的固定上下文" });
  }
  return blocks;
}

export function contextRowDetailView(
  state: FixedContextState,
  rowKey: FixedContextRowKey,
): NativeView {
  const title = `上下文 · ${FIXED_CONTEXT_ROW_NAMES[rowKey]}`;
  const blocks: NativeBlock[] = [];
  const explanation = fixedContextRowExplanation(rowKey);
  if (explanation !== "") blocks.push({ kind: "text", text: explanation });

  if (CONTEXT_SESSION_KEYS.includes(rowKey)) {
    const session = state.sessionMeasurement;
    if (session === undefined) {
      blocks.push({
        kind: "text",
        text: state.loading ? "正在测量实时上下文快照…" : "本会话暂无实时上下文快照",
      });
      return { title, blocks };
    }
    const measured = measuredOf(session);
    const tokens = session.rows[rowKey] ?? 0;
    const names = session.names[rowKey] ?? [];
    const bucketCount = session.counts[rowKey] ?? names.length;
    const ratio = measured > 0 ? tokens / measured : undefined;
    const metrics: NativeMetric[] = [
      {
        label: "Token",
        text: formatTokens(tokens),
        value: tokens,
        help: "实时上下文快照中该类别的 Token。",
      },
      {
        label: "占实时上下文",
        text: formatPercent(ratio, 1),
        value: ratio,
        help: "占实测实时上下文的比例。",
      },
    ];
    if (bucketCount > 0) {
      metrics.push({
        label: "条目数",
        text: count(bucketCount, "个条目"),
        value: bucketCount,
        help: "主机为该类别报告的条目数。",
      });
    }
    blocks.push({ kind: "metrics", metrics });
    if (session.promptSource !== "live") {
      blocks.push({ kind: "text", text: "主机报告的是估算的提示构成（≈）" });
    }
    if (session.throughSeq !== undefined) {
      blocks.push({ kind: "text", text: `测量覆盖至步骤序号 #${session.throughSeq}` });
    }
    if (rowKey === "media" && session.media !== undefined) {
      blocks.push({
        kind: "text",
        text: `${formatCount(session.media.count)} 个媒体部分 · ${(session.media.bytes / 1024).toFixed(1)} KB（主机报告）`,
      });
    }
    if (names.length === 0) {
      blocks.push({
        kind: "text",
        text: "主机报告了该类别的 Token 数，但没有条目标签",
      });
      return { title, blocks };
    }
    blocks.push({
      kind: "text",
      text: "条目为主机按类别给出的前列项；Token 按实时上下文中的报告值计",
    });
    const mark = session.promptSource === "live" ? "" : "≈";
    blocks.push({
      kind: "table",
      title: "条目",
      fields: LIVE_ITEM_FIELDS,
      rows: itemTableRows(names, "live", 1, tokens, mark),
      ...(names.length > ITEM_LIMIT
        ? { more: `… 还有 ${count(names.length - ITEM_LIMIT, "个条目")}` }
        : {}),
    });
    return { title, blocks };
  }

  if (state.measurements.length === 0) {
    if (state.loading) {
      blocks.push({ kind: "text", text: "正在测量本期间的固定上下文…" });
      return { title, blocks };
    }
    if (state.error !== undefined && state.error !== "") {
      blocks.push({
        kind: "callout",
        tone: "warning",
        text: `固定上下文不可用：${state.error}`,
      });
      return { title, blocks };
    }
    if (state.unavailable) {
      blocks.push({ kind: "text", text: "当前版本的 OpenCode 不支持此功能" });
      return { title, blocks };
    }
    const session = state.sessionMeasurement;
    if (session !== undefined) {
      const tokens = session.rows[rowKey] ?? 0;
      const names = session.names[rowKey] ?? [];
      const measured = measuredOf(session);
      const ratio = measured > 0 ? tokens / measured : undefined;
      blocks.push({
        kind: "metrics",
        metrics: [
          {
            label: "每请求 Token",
            text: formatTokens(tokens),
            value: tokens,
            help: "该类别每次请求携带的 Token。",
          },
          {
            label: "占实时上下文",
            text: formatPercent(ratio, 1),
            value: ratio,
            help: "占实测实时上下文的比例。",
          },
        ],
      });
      const mark = session.promptSource === "live" ? "" : "≈";
      blocks.push({
        kind: "table",
        title: "条目",
        fields: LIVE_ITEM_FIELDS,
        rows: itemTableRows(names, "live", 1, tokens, mark),
        ...(names.length > ITEM_LIMIT
          ? { more: `… 还有 ${count(names.length - ITEM_LIMIT, "个条目")}` }
          : {}),
      });
      return { title, blocks };
    }
    blocks.push({ kind: "text", text: "本期间暂无固定上下文样本" });
    return { title, blocks };
  }

  const table = aggregateFixedContext(state.measurements, state.totalSteps);
  const row = table.rows.find((entry) => entry.key === rowKey);
  const growth = state.growth?.find((entry) => entry.category === rowKey);
  if (row === undefined && growth === undefined) {
    blocks.push({
      kind: "text",
      text: state.loading ? "正在测量本期间的固定上下文…" : "测得的样本中没有这一行的数据",
    });
    return { title, blocks };
  }
  const mark = table.estimated ? "≈" : "";
  const metrics: NativeMetric[] = [
    {
      label: "每请求",
      text: `${formatTokens(row?.perRequest ?? 0)}${mark}`,
      value: row?.perRequest ?? 0,
      help: "该类别在每次请求（你的消息发出前）携带的 Token。",
    },
    {
      label: "期间内",
      text: `${formatTokens((row?.inPeriod ?? 0) + (growth?.entered ?? 0))}${mark}`,
      value: (row?.inPeriod ?? 0) + (growth?.entered ?? 0),
      help: "期间内发送的 Token：固定每请求量 × 覆盖步数，加上新增。",
    },
    {
      label: "占启动前缀",
      text: formatPercent(row?.share, 0),
      value: row?.share,
      help: "占全部测量样本固定上下文总量的比例。",
    },
  ];
  if (row?.count !== undefined) {
    metrics.push({
      label: "条目数",
      text: count(row.count, "个条目"),
      value: row.count,
      help: "归因到该类别的不同条目数。",
    });
  }
  blocks.push({ kind: "metrics", metrics });
  const covered = table.totalSteps > 0 ? table.coveredSteps / table.totalSteps : 0;
  blocks.push({
    kind: "text",
    text: `基于 ${count(table.agents, "个代理")} 测量，覆盖本时间范围 ${formatPercent(covered, 0)} 的步骤`,
  });
  if (state.loading) blocks.push({ kind: "text", text: "刷新中…" });
  if (state.error !== undefined && state.error !== "") {
    blocks.push({ kind: "callout", tone: "warning", text: `部分样本失败：${state.error}` });
  }
  if (growth !== undefined && (growth.entered > 0 || growth.reread > 0)) {
    blocks.push({
      kind: "text",
      text: `期间内新增 ≈${formatTokens(growth.entered)} · 后续重读 ≈${formatTokens(growth.reread)}（${count(growth.count, "个条目")}）`,
    });
  }
  blocks.push({
    kind: "text",
    text: "期间内 = 固定每请求量 × 覆盖步数；固定项随每次请求发送（多为缓存读取）",
  });
  if ((row?.allNames.length ?? 0) === 0) {
    blocks.push({ kind: "text", text: "该行暂无主机报告的条目名称" });
    return { title, blocks };
  }
  const names = row!.allNames;
  blocks.push({
    kind: "table",
    title: "条目",
    fields: SETUP_ITEM_FIELDS,
    rows: itemTableRows(names, "setup", table.coveredSteps, row!.inPeriod, mark),
    ...(names.length > ITEM_LIMIT
      ? { more: `… 还有 ${count(names.length - ITEM_LIMIT, "个条目")}` }
      : {}),
  });
  return { title, blocks };
}
