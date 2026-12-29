import { formatCost, formatMoney, formatTokens } from "./core.js";
import { count, formatCount, formatGap, formatPercent } from "./panel-data.js";
import { RULE_DETAIL } from "./recommendations.js";
import type { ContextStats, ConversationUsage, SourceAttribution, StartCostRow } from "./types.js";
import { billedTokens } from "./usage.js";
import type {
  NativeBlock,
  NativeTableCell,
  NativeTableColumn,
  NativeTableRow,
  NativeView,
} from "./view-model.js";

export type RecommendationDetailData =
  | { rule: "long-context"; stats: ContextStats }
  | { rule: "shell-output" | "subagent-reports" | "unused-skill"; attribution: SourceAttribution }
  | { rule: "heavy-start"; start: readonly StartCostRow[] }
  | { rule: "long-conversation"; conversations: readonly ConversationUsage[] };

function money(usage: { cost: number; listCost: number }, estimates: boolean): string {
  return (
    (estimates ? formatMoney(usage.cost, usage.listCost) : undefined) ?? formatCost(usage.cost)
  );
}

function titleOf(title: string): string {
  return title.trim() || "未命名";
}

function textCell(
  text: string,
  tone?: "base" | "muted" | "accent" | "success" | "warning" | "danger",
): NativeTableCell {
  return { text, ...(tone !== undefined ? { tone } : {}) };
}

const SOURCE_FIELDS: readonly NativeTableColumn[] = [
  {
    key: "source",
    label: "来源",
    grow: 1.8,
    help: "归因到这条建议的上下文来源。",
  },
  {
    key: "items",
    label: "条数",
    align: "right",
    grow: 0.75,
    hideBelow: 320,
    help: "归因到该来源的条目或事件数。",
  },
  {
    key: "entered",
    label: "新增",
    align: "right",
    grow: 1.05,
    help: "由该来源带来的上下文新增（≈ 按大小分摊）。",
  },
  {
    key: "reread",
    label: "重读",
    align: "right",
    grow: 1.05,
    help: "被同一链路后续步骤重读的部分（≈）。",
  },
  {
    key: "share",
    label: "占比",
    align: "right",
    grow: 1.2,
    help: "该来源占重读成本的比例。",
  },
];

export function recommendationDetailView(
  title: string,
  rule: string,
  data: RecommendationDetailData | undefined,
  estimates = true,
): NativeView {
  const info = RULE_DETAIL[rule];
  const blocks: NativeBlock[] = [];
  if (info === undefined) {
    blocks.push({ kind: "text", text: "该规则暂无详细信息" });
    return { title, blocks };
  }
  blocks.push({ kind: "text", text: info.why, tone: "muted" });
  blocks.push({ kind: "text", text: info.action, tone: "base" });
  if (info.setting !== undefined)
    blocks.push({ kind: "text", text: `设置项：${info.setting}`, tone: "muted" });

  if (rule === "long-context") {
    const stats = data !== undefined && data.rule === "long-context" ? data.stats : undefined;
    if (stats !== undefined) {
      blocks.push({
        kind: "metrics",
        title: "实测上下文",
        help: "在所选时间范围的各步骤上测得的上下文大小。",
        metrics: [
          {
            label: "上下文均值",
            text: formatTokens(stats.meanContext),
            value: stats.meanContext,
            help: "范围内每步提示大小的均值。",
          },
          {
            label: "上下文峰值",
            text: formatTokens(stats.maxContext),
            value: stats.maxContext,
            help: "范围内单步记录到的最大提示。",
          },
          {
            label: "超过 300k",
            text: `${formatCount(stats.stepsOver300k)} / ${formatCount(stats.steps)} 步`,
            value: stats.stepsOver300k,
            help: "提示超过 300k Token 的步骤数。",
          },
        ],
      });
      blocks.push({
        kind: "text",
        text: "阈值：上下文峰值 > 300k 且上下文均值不低于约 300k（2 × 150k）",
      });
    }
  } else if (rule === "shell-output" || rule === "subagent-reports" || rule === "unused-skill") {
    const attribution = data !== undefined && "attribution" in data ? data.attribution : undefined;
    if (attribution === undefined) return { title, blocks };
    if (attribution.truncated) {
      blocks.push({
        kind: "callout",
        tone: "warning",
        text: "期间过大，无法在不截断的情况下归因来源",
      });
      return { title, blocks };
    }
    const totalDown = attribution.rows.reduce((sum, row) => sum + row.downstream, 0);
    const shareOf = (row: { downstream: number }): number | undefined =>
      totalDown > 0 ? row.downstream / totalDown : undefined;
    const shareCell = (row: { downstream: number }): NativeTableCell => {
      const ratio = shareOf(row);
      return {
        text: formatPercent(ratio, rule === "unused-skill" ? 1 : 0),
        ...(ratio !== undefined
          ? { meter: Math.max(0, Math.min(1, ratio)), meterTone: "accent" as const }
          : {}),
      };
    };
    if (rule === "shell-output" || rule === "subagent-reports") {
      const key = rule === "shell-output" ? "shell" : "subagent result";
      const label = rule === "shell-output" ? "Shell" : "子代理结果";
      const row = attribution.rows.find((entry) => entry.key === key);
      blocks.push({
        kind: "table",
        title: "受影响的来源",
        fields: SOURCE_FIELDS,
        rows:
          row === undefined
            ? []
            : [
                {
                  key: row.key,
                  cells: [
                    textCell(label),
                    textCell(formatCount(row.count)),
                    textCell(`≈${formatTokens(row.growth)}`),
                    textCell(`≈${formatTokens(row.downstream)}`),
                    shareCell(row),
                  ],
                },
              ],
        empty:
          rule === "shell-output"
            ? "该时间范围内没有归因到 Shell 输出"
            : "该时间范围内没有归因到子代理结果",
      });
      blocks.push({
        kind: "text",
        text:
          rule === "shell-output"
            ? "阈值：Shell 占重读成本 25% 以上"
            : "阈值：子代理结果占重读成本 20% 以上",
      });
    } else {
      const skills = attribution.rows
        .filter((entry) => entry.key === "skill" || entry.key.startsWith("skill:"))
        .sort((a, b) => b.count - a.count || a.downstream - b.downstream);
      const rows: NativeTableRow[] = skills.slice(0, 20).map((entry) => ({
        key: entry.key,
        cells: [
          textCell(entry.key.startsWith("skill:") ? entry.key.slice(6) : "未命名技能"),
          textCell(formatCount(entry.count)),
          textCell(`≈${formatTokens(entry.growth)}`),
          textCell(`≈${formatTokens(entry.downstream)}`),
          shareCell(entry),
        ],
      }));
      blocks.push({
        kind: "table",
        title: "技能",
        fields: SOURCE_FIELDS,
        rows,
        ...(skills.length === 0 ? { empty: "该时间范围内没有归因到技能加载" } : {}),
        ...(skills.length > 20 ? { more: `… 还有 ${count(skills.length - 20, "个技能")}` } : {}),
      });
      blocks.push({
        kind: "text",
        text: "阈值：至少加载 3 次，且占重读成本不足 1%",
      });
      if (skills.some((entry) => entry.key === "skill")) {
        blocks.push({
          kind: "text",
          text: "历史主机数据只记录通用的技能工具，无法把这些加载归因到具体技能；实时技能激活会记录技能名称。",
        });
      }
    }
  } else if (rule === "heavy-start") {
    const start = data !== undefined && data.rule === "heavy-start" ? data.start : [];
    const fields: readonly NativeTableColumn[] = [
      { key: "agent", label: "代理", grow: 1.8, help: "启动了该会话的代理。" },
      {
        key: "median",
        label: "Token 中位数",
        align: "right",
        grow: 1.4,
        help: "新会话第一步（在你的消息之前）提示 Token 的中位数。",
      },
      {
        key: "samples",
        label: "新会话数",
        align: "right",
        grow: 1,
        hideBelow: 320,
        help: "为该代理采样的新会话数。",
      },
    ];
    const rows: NativeTableRow[] = start.slice(0, 20).map((entry) => {
      const heavy = entry.median > 40_000;
      return {
        key: entry.agent,
        cells: [
          textCell(entry.agent),
          textCell(formatTokens(entry.median), heavy ? "accent" : "muted"),
          textCell(formatCount(entry.samples)),
        ],
        ...(heavy ? { note: "超过 40k", noteTone: "warning" } : {}),
        ...(heavy ? {} : { tone: "muted" }),
      };
    });
    blocks.push({
      kind: "table",
      title: "会话启动成本",
      fields,
      rows,
      ...(start.length === 0 ? { empty: "该时间范围内没有新启动的会话" } : {}),
    });
    blocks.push({ kind: "text", text: "阈值：首个请求的中位数超过 40k Token" });
  } else if (rule === "long-conversation") {
    const convs = data !== undefined && data.rule === "long-conversation" ? data.conversations : [];
    const total = convs.reduce((sum, entry) => sum + billedTokens(entry.usage), 0);
    const long = convs
      .filter((entry) => entry.spanMs > 86_400_000)
      .sort((a, b) => billedTokens(b.usage) - billedTokens(a.usage));
    const fields: readonly NativeTableColumn[] = [
      { key: "title", label: "标题", grow: 1.8, help: "会话标题（根提示）。" },
      {
        key: "span",
        label: "跨度",
        align: "right",
        grow: 0.9,
        hideBelow: 380,
        help: "第一步到最后一步之间的时间。",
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
        hideBelow: 340,
        help: "占该时间范围计费 Token 的比例。",
      },
      {
        key: "cost",
        label: "成本",
        align: "right",
        grow: 0.95,
        help: "是钱不是 Token：$0 不显示。",
      },
    ];
    const rows: NativeTableRow[] = long.slice(0, 15).map((entry) => {
      const tokens = billedTokens(entry.usage);
      const share = total > 0 ? tokens / total : undefined;
      return {
        key: entry.rootID,
        cells: [
          textCell(titleOf(entry.title)),
          textCell(formatGap(entry.spanMs)),
          textCell(formatTokens(tokens)),
          {
            text: formatPercent(share, 0),
            ...(share === undefined
              ? {}
              : { meter: Math.max(0, Math.min(1, share)), meterTone: "accent" as const }),
          },
          textCell(money(entry.usage, estimates)),
        ],
        ...(entry.agents.length > 0 ? { note: entry.agents.join(", ") } : {}),
        row: { kind: "conversation", value: entry.rootID },
      };
    });
    blocks.push({
      kind: "table",
      title: "超过 24 小时的会话",
      fields,
      rows,
      ...(long.length === 0 ? { empty: "该时间范围内没有超过 24 小时的会话" } : {}),
      ...(long.length > 15 ? { more: `… 还有 ${count(long.length - 15, "个会话")}` } : {}),
    });
    blocks.push({
      kind: "text",
      text: "阈值：第一步到最后一步的跨度超过 24 小时",
    });
  }
  return { title, blocks };
}
