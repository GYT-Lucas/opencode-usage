import { formatCost, formatMoney, formatTokens } from "./core.js";
import { barCell, richLine, textOf } from "./graph.js";
import {
  count,
  fitTable,
  fitRichTable,
  formatCount,
  formatPercent,
  formatTableRow,
  hitBarCell,
  richTable,
  richTableRow,
  shareBarCell,
  truncate,
  type PanelLine,
  type PanelTone,
  type RichTableColumn,
} from "./panel-data.js";
import type {
  AgentUsage,
  ContextStats,
  ConversationUsage,
  Recommendation,
  SourceAttribution,
  StartCostRow,
} from "./types.js";
import { billedTokens } from "./usage.js";

const HEADER: PanelTone = "accent";

function money(usage: { cost: number; listCost: number }, estimates: boolean): string {
  const shown = estimates ? formatMoney(usage.cost, usage.listCost) : undefined;
  return shown ?? formatCost(usage.cost);
}

function promptOf(usage: { input: number; cached: number; cacheWrite: number }): number {
  return usage.input + usage.cached + usage.cacheWrite;
}

export function agentsLines(
  rows: readonly AgentUsage[],
  width: number,
  limit = 40,
  estimates = true,
): PanelLine[] {
  const totalPrompt = rows.reduce((sum, row) => sum + promptOf(row.usage), 0);
  return richTable(
    rows,
    [
      { header: "代理", width: 12, max: 32, cell: (row) => row.agent },
      { header: "步数", width: 6, align: "right", cell: (row) => formatCount(row.usage.steps) },
      {
        header: "会话",
        width: 5,
        align: "right",
        priority: 5,
        cell: (row) => formatCount(row.sessions),
      },
      {
        header: "提示",
        width: 7,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => formatTokens(promptOf(row.usage)),
      },
      {
        header: "缓存",
        width: 7,
        max: 10,
        align: "right",
        priority: 3,
        cell: (row) => formatTokens(row.usage.cached),
      },
      {
        header: "命中",
        width: 12,
        max: 15,
        align: "right",
        priority: 4,
        cell: (row, column) => {
          const prompt = promptOf(row.usage);
          return hitBarCell(prompt > 0 ? row.usage.cached / prompt : undefined, column);
        },
      },
      {
        header: "输出",
        width: 7,
        max: 9,
        align: "right",
        priority: 6,
        cell: (row) => formatTokens(row.usage.output + row.usage.reasoning),
      },
      {
        header: "成本",
        width: 8,
        max: 9,
        align: "right",
        priority: 1,
        cell: (row) => money(row.usage, estimates),
      },
      {
        header: "占比",
        width: 11,
        max: 13,
        align: "right",
        priority: 7,
        cell: (row, column) =>
          shareBarCell(totalPrompt > 0 ? promptOf(row.usage) / totalPrompt : undefined, column),
      },
    ],
    width,
    {
      limit,
      empty: "该时间范围内没有用量记录",
      more: (remaining) => `… 还有 ${count(remaining, "个代理")} · 缩小时间范围`,
    },
  );
}

function basename(path: string): string {
  if (path === "") return "";
  const parts = path.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function titleOf(title: string): string {
  return title.trim() || "未命名";
}

export function conversationLines(
  rows: readonly ConversationUsage[],
  width: number,
  options: { limit?: number | undefined; estimates?: boolean | undefined; totalTokens: number },
): PanelLine[] {
  const limit = options.limit ?? 5;
  const estimates = options.estimates !== false;
  const lines: PanelLine[] = [{ text: "最大的会话", tone: HEADER }];
  if (rows.length === 0) {
    lines.push({ text: truncate("该时间范围内没有会话", width), tone: "muted" });
    return lines;
  }
  type View = {
    title: string;
    dir: string;
    sessions: string;
    agents: string;
    tokens: string;
    share: number | undefined;
    shareText: string;
    cost: string;
  };
  const viewOf = (row: ConversationUsage): View => {
    const tokens = billedTokens(row.usage);
    const share = options.totalTokens > 0 ? tokens / options.totalTokens : undefined;
    return {
      title: titleOf(row.title),
      dir: basename(row.directory),
      sessions:
        row.subagents > 0
          ? `${row.sessions}（${row.subagents} 子代理）`
          : formatCount(row.sessions),
      agents: row.agents.join(", "),
      tokens: formatTokens(tokens),
      share,
      shareText: formatPercent(share, 0),
      cost: money(row.usage, estimates),
    };
  };
  const columns: readonly RichTableColumn<View>[] = [
    { header: "标题", width: 14, max: 36, cell: (row) => row.title },
    { header: "目录", width: 10, max: 20, priority: 4, cell: (row) => row.dir },
    { header: "会话", width: 5, align: "right", priority: 5, cell: (row) => row.sessions },
    { header: "代理", width: 10, max: 18, priority: 3, cell: (row) => row.agents },
    { header: "Token", width: 7, max: 10, align: "right", cell: (row) => row.tokens },
    {
      header: "占比",
      width: 11,
      max: 13,
      align: "right",
      priority: 2,
      cell: (row, column) => shareBarCell(row.share, column),
    },
    { header: "成本", width: 8, max: 9, align: "right", priority: 1, cell: (row) => row.cost },
  ];
  const fitted = fitRichTable(columns, width);
  if (fitted.length === 0) {
    lines.push({ text: truncate("宽度不足以显示表格", width), tone: "muted" });
    return lines;
  }
  lines.push({
    text: formatTableRow(
      fitted.map((column) => column.header),
      fitted.map((column) => column.width),
      fitted.map((column) => column.align),
    ),
    tone: HEADER,
  });
  for (const row of rows.slice(0, limit)) {
    lines.push(
      richLine(richTableRow(fitted, viewOf(row)), {
        tone: "base",
        row: { kind: "conversation", value: row.rootID },
      }),
    );
  }
  if (rows.length > limit)
    lines.push({
      text: truncate(`… 还有 ${count(rows.length - limit, "个会话")}`, width),
      tone: "muted",
    });
  return lines;
}

export function sourceLines(attribution: SourceAttribution, width: number): PanelLine[] {
  const lines: PanelLine[] = [
    { text: "上下文新增来源", tone: HEADER },
    {
      text: truncate("步骤之间的新增，按条目大小分摊，并计入后续重读（≈ 为估算）", width),
      tone: "muted",
    },
  ];
  if (attribution.truncated) {
    lines.push({
      text: truncate("期间过大，归因结果已被截断", width),
      tone: "warning",
    });
    return lines;
  }
  if (attribution.rows.length === 0) {
    lines.push({
      text: truncate("该时间范围内没有可归因的上下文新增", width),
      tone: "muted",
    });
    return lines;
  }
  const totalDown = attribution.rows.reduce((sum, row) => sum + row.downstream, 0);
  type View = { source: string; count: string; entered: string; reread: string; share: string };
  const columns = fitTable<View>(
    [
      { header: "来源", width: 14, max: 32, cell: (row) => row.source },
      { header: "条数", width: 6, align: "right", priority: 3, cell: (row) => row.count },
      {
        header: "新增",
        width: 8,
        max: 10,
        align: "right",
        priority: 1,
        cell: (row) => row.entered,
      },
      {
        header: "重读",
        width: 8,
        max: 10,
        align: "right",
        priority: 2,
        cell: (row) => row.reread,
      },
      { header: "占比", width: 6, align: "right", priority: 4, cell: (row) => row.share },
    ],
    width,
  );
  if (columns.length === 0)
    return [...lines, { text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  lines.push({
    text: formatTableRow(
      columns.map((column) => column.header),
      columns.map((column) => column.width),
      columns.map((column) => column.align),
    ),
    tone: HEADER,
  });
  const rows = [...attribution.rows]
    .sort((a, b) => b.downstream - a.downstream || a.key.localeCompare(b.key))
    .slice(0, 20);
  for (const row of rows) {
    const view: View = {
      source: row.key.startsWith("skill:")
        ? `技能: ${row.key.slice(6)}`
        : row.key === "skill"
          ? "技能（未命名）"
          : row.key,
      count: formatCount(row.count),
      entered: `≈${formatTokens(row.growth)}`,
      reread: `≈${formatTokens(row.downstream)}`,
      share: formatPercent(totalDown > 0 ? row.downstream / totalDown : undefined, 0),
    };
    lines.push({
      text: formatTableRow(
        columns.map((column) => column.cell(view)),
        columns.map((column) => column.width),
        columns.map((column) => column.align),
      ),
      tone: "base",
    });
  }
  if (attribution.rows.length > rows.length) {
    lines.push({
      text: truncate(`… 还有 ${count(attribution.rows.length - rows.length, "个来源")}`, width),
      tone: "muted",
    });
  }
  return lines;
}

/** Placeholder replaced by the TUI/Desktop with the live fixed-context table. */
export function fixedContextSlotLine(): PanelLine {
  return {
    text: "固定上下文由 TUI 与 Desktop 客户端实时测量",
    tone: "muted",
    slot: "fixedContext",
  };
}

export function startCostLines(rows: readonly StartCostRow[], width: number): PanelLine[] {
  const lines: PanelLine[] = [{ text: "会话启动成本", tone: HEADER }];
  if (rows.length === 0) {
    lines.push({ text: truncate("本期间没有新启动的会话", width), tone: "muted" });
    return lines;
  }
  const maxMedian = Math.max(0, ...rows.map((row) => row.median));
  lines.push(
    ...richTable(
      rows,
      [
        { header: "代理", width: 14, max: 32, cell: (row) => row.agent },
        {
          header: "Token 中位数",
          width: 16,
          max: 22,
          align: "right",
          cell: (row, column) => {
            const parts = barCell(
              maxMedian > 0 ? row.median / maxMedian : undefined,
              formatTokens(row.median),
              column,
              "accent",
            );
            return { text: textOf(parts), parts };
          },
        },
        {
          header: "新会话数",
          width: 12,
          align: "right",
          priority: 1,
          cell: (row) => formatCount(row.samples),
        },
      ],
      width,
    ),
  );
  return lines;
}

export function recommendationsLines(rows: readonly Recommendation[], width: number): PanelLine[] {
  const lines: PanelLine[] = [{ text: "改进建议", tone: HEADER }];
  if (rows.length === 0) {
    lines.push({ text: truncate("该时间范围内没有明显问题", width), tone: "muted" });
    return lines;
  }
  lines.push({
    text: truncate("打开一条建议，可查看受影响的条目与具体阈值", width),
    tone: "muted",
  });
  rows.forEach((row, index) => {
    lines.push({
      text: truncate(`${index + 1}. ${row.figure}`, width),
      tone: "base",
      row: { kind: "recommendation", value: row.rule },
    });
    const setting = row.setting === undefined ? "" : ` · 设置项 ${row.setting}`;
    lines.push({ text: truncate(`   ${row.advice}${setting}`, width), tone: "muted" });
  });
  return lines;
}

export function tokensSummaryLines(data: {
  tokens: number;
  steps: number;
  conversations: number;
  subagents: number;
  cacheHit: number | undefined;
  burn: { tokens: number; perHour: number };
  width: number;
}): PanelLine[] {
  const { width } = data;
  const cache = data.cacheHit === undefined ? "–" : formatPercent(data.cacheHit, 0);
  const lines: PanelLine[] = [
    { text: "Token", tone: HEADER },
    {
      text: truncate(
        `${formatTokens(data.tokens)} Token · ${formatCount(data.steps)} 步 · ${formatCount(data.conversations)} 个会话 · ${formatCount(data.subagents)} 个子代理 · 缓存 ${cache}`,
        width,
      ),
      tone: "base",
    },
    {
      text: truncate(
        `近 5 小时 ${formatTokens(data.burn.tokens)} Token · ${formatTokens(data.burn.perHour)}/小时`,
        width,
      ),
      tone: "muted",
    },
  ];
  return lines;
}

export function contextRowNote(context: ContextStats, width: number): PanelLine {
  return {
    text: truncate(
      `上下文均值 ${formatTokens(context.meanContext)} · 最大 ${formatTokens(context.maxContext)} · ${formatCount(context.stepsOver300k)} 步超过 300k`,
      width,
    ),
    tone: "muted",
  };
}
