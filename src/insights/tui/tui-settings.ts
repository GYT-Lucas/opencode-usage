import type { Context } from "@opencode/plugin/tui/context";
import {
  DEFAULT_FIELDS,
  DEFAULT_LABELS,
  type LineFields,
  type LineLabels,
} from "../shared/lib/core.js";
import {
  MAX_LABEL_LENGTH,
  MAX_QUOTA_NAME_LENGTH,
  parseSidebarTurns,
  type ServerPolicy,
  type UsageSettings,
  type UsageSettingsPatch,
} from "../shared/lib/settings.js";
import { sanitizeText } from "../shared/lib/text.js";
import { formatBytes, type DebugInfo } from "./debug-client.js";
import { PLUGIN_VERSION } from "./version.js";

/**
 * The TUI's settings editor. The TUI SDK has no plugin settings page, so the
 * editor is a command (`/insights-settings` or the command palette) that opens
 * the host's native select/prompt/confirm dialogs. Every change goes through
 * the shared settings RPC, so the Desktop and every other TUI follow it
 * immediately.
 */

export type SettingsDialogState = {
  readonly settings: () => UsageSettings;
  readonly policy: () => ServerPolicy;
  readonly error: () => string | undefined;
  refresh(): Promise<void>;
  update(patch: UsageSettingsPatch): Promise<void>;
  reset(): Promise<void>;
  readonly debugInfo: () => DebugInfo | undefined;
  clearDebug(): Promise<void>;
};

type MainChoice =
  | "enabled"
  | "capture"
  | "pricing"
  | "turnTotals"
  | "fields"
  | "labels"
  | "panel"
  | "sidebar"
  | "sidebarTurns"
  | "quota"
  | "quotaName"
  | "debug"
  | "debugInfo"
  | "debugClear"
  | "retry"
  | "reset"
  | "done";

const FIELD_TITLES: Record<keyof LineFields, string> = {
  clock: "时间",
  delta: "距上次提示的间隔",
  model: "服务商与模型",
  variant: "模型变体",
  turn: "回合标签前缀",
  session: "会话累计",
  reasoning: "推理 Token",
  cost: "成本",
  cacheExpiry: "缓存过期警告",
};

const LABEL_TITLES: Record<keyof LineLabels, string> = {
  delta: "距上次提示的间隔",
  turn: "回合前缀",
  session: "会话前缀",
  step: "单步",
  steps: "多步",
  input: "未缓存输入",
  cached: "缓存输入",
  output: "输出",
  reasoning: "推理",
  cost: "成本",
  estimate: "估算标记",
  cacheExpired: "缓存过期警告",
  providerChanged: "服务商切换警告",
  modelChanged: "模型切换警告",
};

function onOff(value: boolean): string {
  return value ? "开" : "关";
}

function fieldsSummary(settings: UsageSettings): string {
  const enabled = Object.keys(DEFAULT_FIELDS).filter(
    (key) => settings.fields[key as keyof LineFields],
  ).length;
  return `${enabled}/${Object.keys(DEFAULT_FIELDS).length} 项开启`;
}

function labelsSummary(settings: UsageSettings): string {
  const custom = Object.keys(DEFAULT_LABELS).filter((key) => {
    const name = key as keyof LineLabels;
    return settings.labels[name] !== DEFAULT_LABELS[name];
  }).length;
  return custom === 0 ? "默认" : `${custom} 项自定义`;
}

export async function openUsageInsightsSettings(
  ctx: Context,
  state: SettingsDialogState,
): Promise<void> {
  for (;;) {
    const current = state.settings();
    const error = state.error();
    if (!current.enabled) {
      const choice = await ctx.ui.dialog.select<"enabled" | "done">({
        title: "用量统计设置",
        options: [
          { title: "启用", value: "enabled", description: "关", category: "通用" },
          {
            title: "版本",
            value: "done",
            description: `v${PLUGIN_VERSION}`,
            category: "关于",
            disabled: true,
          },
          { title: "完成", value: "done", category: "操作" },
        ],
      });
      if (choice === "enabled") await state.update({ enabled: true });
      return;
    }
    const choice = await ctx.ui.dialog.select<MainChoice>({
      title: "用量统计设置",
      placeholder: "筛选设置",
      options: [
        {
          title: "启用",
          value: "enabled",
          description: onOff(current.enabled),
          category: "通用",
        },
        {
          title: "记录新用量",
          value: "capture",
          description: onOff(current.capture),
          category: "通用",
        },
        ...(error === undefined
          ? []
          : [
              {
                title: "设置服务不可用",
                value: "done" as const,
                description: error,
                category: "连接",
                disabled: true,
              },
              {
                title: "重试连接",
                value: "retry" as const,
                description: "重新加载共享设置",
                category: "连接",
              },
            ]),
        {
          title: "官方定价估算",
          value: "pricing",
          description: onOff(current.pricing),
          category: "记录",
        },
        {
          title: "回合 Token 口径",
          value: "turnTotals",
          description: current.turnTotals === "sum" ? "累计每一步" : "最后一步",
          category: "实时行",
        },
        {
          title: "显示字段",
          value: "fields",
          description: fieldsSummary(current),
          category: "实时行",
        },
        {
          title: "行内标签",
          value: "labels",
          description: labelsSummary(current),
          category: "实时行",
        },
        {
          title: "统计面板",
          value: "panel",
          description: onOff(current.panel),
          category: "界面",
        },
        {
          title: "侧栏历史",
          value: "sidebar",
          description: onOff(current.sidebar),
          category: "界面",
        },
        {
          title: "侧栏回合数",
          value: "sidebarTurns",
          description: String(current.sidebarTurns),
          category: "界面",
        },
        {
          title: "OpenCode Go 额度",
          value: "quota",
          description: onOff(current.quota),
          category: "额度",
        },
        {
          title: "额度名称",
          value: "quotaName",
          description: current.quotaName || "服务商默认",
          category: "额度",
        },
        {
          title: "服务器维护",
          value: "done",
          description: state.policy().maintenance ? "允许" : "服务器策略已禁用",
          category: "服务器策略",
          disabled: true,
        },
        {
          title: "暴露数据库路径",
          value: "done",
          description: state.policy().exposePaths ? "是" : "否",
          category: "服务器策略",
          disabled: true,
        },
        {
          title: "数据库路径",
          value: "done",
          description: "OPENCODE_USAGE_INSIGHTS_DB",
          category: "服务器策略",
          disabled: true,
        },
        {
          title: "重置设置",
          value: "reset",
          description: "恢复全部共享设置为默认值",
          category: "重置",
        },
        {
          title: "调试日志",
          value: "debug",
          description: onOff(current.debug),
          category: "调试",
        },
        {
          title: "日志文件",
          value: "debugInfo",
          description:
            state.debugInfo() === undefined
              ? "加载中…"
              : `${state.debugInfo()!.path} · ${formatBytes(state.debugInfo()!.bytes)}`,
          category: "调试",
          disabled: true,
        },
        {
          title: "清空调试日志",
          value: "debugClear",
          description: "删除当前的调试日志文件",
          category: "调试",
        },
        {
          title: "版本",
          value: "done",
          description: `v${PLUGIN_VERSION}`,
          category: "关于",
          disabled: true,
        },
        { title: "完成", value: "done", category: "操作" },
      ],
    });
    if (choice === undefined || choice === "done") return;

    switch (choice) {
      case "enabled":
        await state.update({ enabled: !current.enabled });
        break;
      case "capture":
        await state.update({ capture: !current.capture });
        break;
      case "pricing":
        await state.update({ pricing: !current.pricing });
        break;
      case "turnTotals":
        await editTurnTotals(ctx, state, current);
        break;
      case "fields":
        await editFields(ctx, state, current);
        break;
      case "labels":
        await editLabels(ctx, state, current);
        break;
      case "panel":
        await state.update({ panel: !current.panel });
        break;
      case "sidebar":
        await state.update({ sidebar: !current.sidebar });
        break;
      case "sidebarTurns":
        await editSidebarTurns(ctx, state, current);
        break;
      case "quota":
        await state.update({ quota: !current.quota });
        break;
      case "quotaName":
        await editQuotaName(ctx, state, current);
        break;
      case "retry":
        await state.refresh();
        break;
      case "reset":
        await reset(ctx, state);
        break;
      case "debug":
        await state.update({ debug: !current.debug });
        break;
      case "debugInfo": {
        const info = state.debugInfo();
        await ctx.ui.dialog.alert({
          title: "调试日志",
          message:
            info === undefined ? "日志尚不可用。" : `${info.path} · ${formatBytes(info.bytes)}`,
        });
        break;
      }
      case "debugClear":
        await state.clearDebug();
        ctx.ui.toast.show({ message: "调试日志已清空", variant: "success" });
        break;
    }
  }
}

async function editTurnTotals(
  ctx: Context,
  state: SettingsDialogState,
  current: UsageSettings,
): Promise<void> {
  const value = await ctx.ui.dialog.select<"latest" | "sum">({
    title: "回合 Token 口径",
    current: current.turnTotals,
    options: [
      {
        title: "最后一步",
        value: "latest",
        description: "回合结束时提示的大小",
        category: "当前",
      },
      {
        title: "累计每一步",
        value: "sum",
        description: "把回合内每一步的提示相加",
        category: "当前",
      },
    ],
  });
  if (value === undefined) return;
  await state.update({ turnTotals: value });
}

async function editFields(
  ctx: Context,
  state: SettingsDialogState,
  current: UsageSettings,
): Promise<void> {
  const key = await ctx.ui.dialog.select<keyof LineFields>({
    title: "实时行字段",
    current: undefined,
    options: (Object.keys(DEFAULT_FIELDS) as (keyof LineFields)[]).map((name) => ({
      title: FIELD_TITLES[name],
      value: name,
      description: onOff(current.fields[name]),
      category: "当前",
    })),
  });
  if (key === undefined) return;
  await state.update({ fields: { [key]: !current.fields[key] } });
}

async function editLabels(
  ctx: Context,
  state: SettingsDialogState,
  current: UsageSettings,
): Promise<void> {
  const key = await ctx.ui.dialog.select<keyof LineLabels>({
    title: "行内标签",
    placeholder: "筛选标签",
    current: undefined,
    options: (Object.keys(DEFAULT_LABELS) as (keyof LineLabels)[]).map((name) => ({
      title: LABEL_TITLES[name],
      value: name,
      description: current.labels[name] || "（空）",
      category: "当前",
    })),
  });
  if (key === undefined) return;

  const value = await ctx.ui.dialog.prompt({
    title: LABEL_TITLES[key],
    description: "显示在实时行上的文字。留空可隐藏该标签。",
    value: current.labels[key],
  });
  if (value === undefined) return;
  await state.update({ labels: { [key]: sanitizeText(value, MAX_LABEL_LENGTH) } });
}

async function editSidebarTurns(
  ctx: Context,
  state: SettingsDialogState,
  current: UsageSettings,
): Promise<void> {
  const value = await ctx.ui.dialog.prompt({
    title: "侧栏回合数",
    description: "TUI 侧栏与 Desktop 回合页显示的回合数（1-50）。",
    value: String(current.sidebarTurns),
  });
  if (value === undefined) return;
  const turns = parseSidebarTurns(value);
  if (turns === undefined) {
    await ctx.ui.dialog.alert({
      title: "回合数无效",
      message: "请输入 1 到 50 的整数。未保存任何更改。",
    });
    return;
  }
  await state.update({ sidebarTurns: turns });
}

async function editQuotaName(
  ctx: Context,
  state: SettingsDialogState,
  current: UsageSettings,
): Promise<void> {
  const value = await ctx.ui.dialog.prompt({
    title: "额度名称",
    description: "显示在 Go 仪表上方。留空则使用服务商名称或 OpenCode Go。",
    value: current.quotaName,
  });
  if (value === undefined) return;
  await state.update({ quotaName: sanitizeText(value.trim(), MAX_QUOTA_NAME_LENGTH) });
}

async function reset(ctx: Context, state: SettingsDialogState): Promise<void> {
  const current = state.policy();
  const confirmed = await ctx.ui.dialog.confirm({
    title: "重置用量统计设置",
    message: `恢复内置的实时行、面板与额度设置${current.maintenance ? "" : "（服务器维护已禁用）"}？`,
    label: { confirm: "重置", cancel: "取消" },
  });
  if (confirmed) await state.reset();
}
