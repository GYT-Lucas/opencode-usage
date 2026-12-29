/** File-backed settings for the TUI and its Settings lines. */
import type { Words } from "../core/types.js";
import {
  type CursorQuotaPlan,
  getCursorPlanDisplayName,
  getEffectiveCursorIncludedApiUsd,
} from "../lib/cursor-pricing.js";
import { isRecord } from "../lib/json-guards.js";
import { ROLE_THEME } from "../settings/display.js";
import {
  checkSetting,
  defaultSettings,
  diffSettings,
  keysUnder,
  SETTINGS_SCHEMA,
  type SettingRule,
  type Settings,
  setPath,
  THEME_COLOR_NAMES,
} from "../settings/schema.js";
import {
  DEFAULT_WORDS,
  type DurationStyle,
  formatDuration,
  largestUnit,
  percentText,
} from "../view/format.js";
import {
  type FieldValue,
  PRESET_CHOICES,
  type PresetName,
  presetChoice,
  presetLabel,
  presetValues,
} from "../view/presets.js";
import type { Surface } from "../view/select.js";
import { renameRow, setIn, stepIn } from "../view/settings-edit.js";
import type { ColorRole } from "../view/text.js";

/** Named colors follow OpenCode's theme; hex colors stay fixed; bar follows the row's level. */
export type ColorChoice = NonNullable<Settings["colors"]["good"]>;
export type ColorName = Exclude<ColorChoice, "bar" | `#${string}`>;
export const COLOR_NAMES = THEME_COLOR_NAMES.filter((name): name is ColorName => name !== "bar");
type StatusDetail = Settings["statusLine"]["detail"];

export {
  type FieldValue,
  type PresetName,
  presetChoice,
  presetLabel,
  presetValues,
  renameRow,
  setIn,
  stepIn,
};

/** The settings the TUI shows: the saved ones, with the Settings tabs' draft on top. */
export type DisplaySettings = Settings;

/** Every colored thing: its Colors line and group. */
const COLOR_LINES: ReadonlyArray<{
  role: ColorRole;
  title: string;
  group?: string;
}> = [
  { role: "good", title: "剩余充足", group: "进度条" },
  { role: "warning", title: "所剩不多" },
  { role: "low", title: "即将耗尽" },
  { role: "empty", title: "进度条已用部分" },
  { role: "title", title: "面板标题", group: "名称" },
  { role: "provider", title: "服务商名称" },
  { role: "account", title: "账户（Pro 等）" },
  { role: "label", title: "行标签" },
  { role: "percent", title: "百分比数字", group: "数字与时间" },
  { role: "reset", title: "重置时间" },
  { role: "value", title: "余额及其他文本" },
  { role: "error", title: "错误" },
  { role: "statusName", title: "服务商名称", group: "状态行" },
  { role: "separator", title: "分隔符" },
  { role: "arrows", title: "‹ +N › 箭头" },
];

/** The theme color each role gets unless you change it. */
export const THEME_COLORS = ROLE_THEME;
const SURFACES: readonly Surface[] = ["sidebar", "collapsed", "statusLine", "toast"];

/** The value at a field's path, for example "layout.barWidth". */
export function valueAt(settings: unknown, path: string): FieldValue {
  let value = settings;
  for (const key of path.split(".")) value = isRecord(value) ? value[key] : undefined;
  return value as FieldValue;
}

// ---------------------------------------------------------------------------------------------
// The Settings pages: one line per setting, every page from this table.

/**
 * The quota window's Settings pages. The tab bar shows Layout (the pages layout as "All places",
 * which also holds the `words` lines, then sidebar, collapsed, statusLine and toast), Colors and
 * Providers.
 */
export type SettingsTab =
  | "studio"
  | "sidebar"
  | "collapsed"
  | "statusLine"
  | "toast"
  | "colors"
  | "layout"
  | "providers";

export function isSurfaceTab(tab: SettingsTab): tab is Surface {
  return SURFACES.includes(tab as Surface);
}

/**
 * One setting line: ‹ › step through `values`; a color line also takes a typed "#rrggbb", a
 * line with a `placeholder` a typed number. Its `path` ("layout.barWidth") is also its id; its
 * default and the values it accepts are the setting's in SETTINGS_SCHEMA.
 */
export type Field = {
  path: keyof typeof SETTINGS_SCHEMA;
  tab: SettingsTab;
  title: string;
  values: readonly FieldValue[];
  show: (value: FieldValue) => string;
  /** The values ‹ › step through when some of `values` don't fit the other settings. */
  choices?: (settings: DisplaySettings) => readonly FieldValue[];
  /** A heading above the line, which starts a group. */
  group?: string;
  /** Short muted text after the value. */
  note?: string;
  /** The preset on top of the tab sets this line. */
  preset?: PresetName;
  color?: true;
  /** A number you type ("a dollar amount"); nothing typed is null. */
  placeholder?: string;
  /** On the Providers tab: nested under this provider's tick, while it is ticked. */
  provider?: string;
};

type Show = (value: FieldValue) => string;
type FieldOptions = Partial<Omit<Field, "path" | "title" | "show">>;

/**
 * A setting line on the page of its first key ("toast" in "toast.seconds") unless it names one.
 * A choice steps through its values and a switch through off and on; a number, a color or a
 * separator names the `values` it steps through, or none when you type it.
 */
function field(path: Field["path"], title: string, show: Show, options: FieldOptions = {}): Field {
  const rule: SettingRule = SETTINGS_SCHEMA[path];
  const values =
    rule.kind === "choice" ? rule.values : rule.kind === "boolean" ? [false, true] : [];
  const tab = path.split(".")[0] as SettingsTab;
  return { path, tab, title, values, show, ...options };
}

const onOff = (off: string, on: string) => (value: FieldValue) => (value ? on : off);

/** One switch per place: the Limits tab always shows the pace. */
function runsOutField(surface: Surface, where: string, options: FieldOptions = {}): Field {
  const note = "当消耗速度会在重置前耗尽时";
  return field(`${surface}.runsOut`, "耗尽倒计时", onOff("关", where), { note, ...options });
}

function colorTitle(choice: FieldValue): string {
  return choice === "bar" ? "跟随进度条" : String(choice);
}

/** A color line; undefined follows the theme. The bar colors themselves can't follow the bar. */
function colorField({ role, title, group }: (typeof COLOR_LINES)[number]): Field {
  const isLevel = role === "good" || role === "warning" || role === "low";
  const values = [undefined, ...COLOR_NAMES, ...(isLevel ? [] : ["bar"])];
  const show = (value: FieldValue) =>
    value === undefined ? `${colorTitle(ROLE_THEME[role])}（主题）` : colorTitle(value);
  return field(`colors.${role}`, title, show, { group, values, color: true });
}

const COLOR_FIELDS = COLOR_LINES.map(colorField);
const THRESHOLDS = [10, 15, 20, 25, 30, 40, 50, 60];
const STATUS_DETAILS: Record<StatusDetail, string> = {
  auto: "能放多少放多少",
  one: "单个服务商大进度条",
  full: "进度条、百分比与重置",
  bar: "进度条与百分比",
  reset: "百分比与重置",
  numbers: "仅百分比",
};
const TOAST = { preset: "toast" } as const;
const LAYOUT = { preset: "layout" } as const;
/** The `words` lines, which every place follows: on All places. */
const ALL_PLACES = { tab: "layout" } as const;
const unit = (word: string) => (value: FieldValue) => `${value} ${word}`;
const percentLeft = (value: FieldValue) => `剩余 ${value}%`;
const RESET_NOTICES: Record<string, string> = { weekly: "每周限额", all: "所有限额" };
const MINUTE_MS = 60_000;
/** A reset 2h 14m away and one 5d 3h 20m away, as each reset style writes them. */
const RESET_EXAMPLES_MS = [134 * MINUTE_MS, 7_400 * MINUTE_MS];
const named = (names: Record<string, string>) => (value: FieldValue) =>
  names[String(value)] ?? String(value);
const usd = (unset: string) => (value: FieldValue) =>
  typeof value === "number" ? `每月 $${value}` : unset;
const CURSOR = { provider: "cursor" } as const;
/** A Cursor plan with the API use it includes, e.g. "Pro: 每月 $20". */
const cursorPlan = (value: FieldValue) => {
  const plan = value as CursorQuotaPlan;
  const includedUsd = getEffectiveCursorIncludedApiUsd({ plan });
  return includedUsd === undefined
    ? "未设置"
    : `${getCursorPlanDisplayName(plan)}：每月 $${includedUsd}`;
};
const SHOW = {
  onOff: onOff("关", "开"),
  tokensLine: onOff("隐藏", "显示"),
  detail: (value) => STATUS_DETAILS[value as StatusDetail],
  resetCredits: named({
    off: "关",
    count: "3",
    compact: "3 · 01-15",
    expiry: "3 · 2027-01-15",
    countdown: "3 · 25d",
    detailed: "3 · 01-15 08:00",
  }),
  width: (value) => (value ? `最多 ${value} 列` : "全部剩余空间"),
  scroll: (value) => (value ? `每 ${value} 秒` : "关"),
  afterReply: (value) =>
    value === "low" ? "仅所剩不多时" : value === "always" ? "每次回复" : "关",
  resetNotice: (value) => RESET_NOTICES[String(value)] ?? "关",
  bar: named({
    none: "无进度条",
    blocks: "方块",
    "rounded-blocks": "圆角方块",
    shades: "阴影",
    "rounded-shades": "圆角阴影",
    line: "线条",
    squares: "方框",
    dots: "圆点",
  }),
  barWidth: (value) => (value === "fill" ? "填满剩余空间" : `${value} 列`),
  indent: (value) => (value === 1 ? "1 空格" : `${value} 空格`),
  gap: (value) => (value === 1 ? "1 空行" : value ? `${value} 空行` : "无"),
  separator: (value) => (String(value).trim() ? `"${String(value).trim()}"` : "空格"),
  percent: (value) =>
    percentText({ ...DEFAULT_WORDS, percent: value as Words["percent"] }, 58, true),
  reset: (value) =>
    value === "percent"
      ? `62% · ${largestUnit(RESET_EXAMPLES_MS[1] as number)}`
      : RESET_EXAMPLES_MS.map((ms) => formatDuration(ms, value as DurationStyle, 1)).join(" · "),
  decimals: (value) =>
    `${value} (${formatDuration(RESET_EXAMPLES_MS[0] as number, "decimal", Number(value))})`,
  minutes: (value) => `每 ${Number(value) / MINUTE_MS} 分钟`,
  timeout: (value) => (value === null ? "各服务商自带" : `${Number(value) / 1_000} 秒后`),
  days: (value) => (value === 1 ? "每天" : `每 ${value} 天`),
  day: (value) => (typeof value === "number" ? `第 ${value} 天` : "自然月"),
  rows: named({ summary: "仅主要行", detailed: "全部行" }),
  rowNames: named({ short: "5h, 7d, 30d", full: "Weekly, Daily, …" }),
  toastLayout: named({ grouped: "分组", detailed: "详细" }),
  models: named({ false: "全部", true: "仅当前模型" }),
  tokens: named({ current: "本会话", tree: "含子代理" }),
  limitHit: named({ false: "照常重试", true: "等待重置" }),
  levelBy: named({ left: "剩余占比", pace: "消耗速度" }),
} satisfies Record<string, Show>;
// "Getting low" stays at or above "almost out", so ‹ › skip the values that would break that.
const warningChoices = (settings: DisplaySettings) =>
  THRESHOLDS.filter((value) => value >= settings.colors.lowBelow);
const lowChoices = (settings: DisplaySettings) =>
  THRESHOLDS.filter((value) => value <= settings.colors.warningBelow);

/** Every plain setting, in the order its tab shows it. */
export const FIELDS: readonly Field[] = [
  field("sidebar.sessionTokens", "会话 Token 行", SHOW.tokensLine, {
    group: "显示内容",
  }),
  field("sidebar.showPlan", "显示订阅套餐", SHOW.onOff, {
    group: "显示内容",
  }),
  field("sidebar.resetCredits", "OpenAI 重置", SHOW.resetCredits, {
    note: "需要 服务商 → OpenAI → 限额重置",
  }),
  runsOutField("sidebar", "行下方"),
  runsOutField("collapsed", "服务商下方", { group: "显示内容" }),
  field("statusLine.withSidebar", "与侧栏同时显示", onOff("隐藏状态行", "同时显示"), {
    group: "显示时机",
  }),
  field("statusLine.home", "显示在主页底部", SHOW.onOff, {
    note: "即使消息框状态行已关闭",
  }),
  field("statusLine.position", "位置", (value) =>
    value === "above" ? "输入框上方" : "输入框下方",
  ),
  field("statusLine.detail", "显示", SHOW.detail, { group: "显示内容" }),
  field("statusLine.showPlan", "显示订阅套餐", SHOW.onOff, {
    group: "显示内容",
  }),
  field("statusLine.resetCredits", "OpenAI 重置", SHOW.resetCredits, {
    note: "需要 服务商 → OpenAI → 限额重置",
  }),
  runsOutField("statusLine", "服务商之后"),
  field("statusLine.width", "宽度", SHOW.width, {
    group: "宽度与滚动",
    values: [0, 40, 60, 80],
  }),
  field("statusLine.autoScrollSeconds", "自动滚动", SHOW.scroll, { values: [0, 5, 10] }),
  field("toast.afterReply", "每次回复后", SHOW.afterReply, {
    group: "显示时机",
    ...TOAST,
  }),
  field("toast.afterQuestion", "向你提问后", SHOW.onOff, TOAST),
  field("toast.afterCompaction", "压缩后", SHOW.onOff, TOAST),
  field("toast.whenAllFail", "所有服务商失败时", SHOW.onOff, TOAST),
  field("toast.resetNotice", "限额重置时", SHOW.resetNotice, TOAST),
  field("toast.layout", "布局", SHOW.toastLayout, { group: "外观" }),
  field("toast.seconds", "停留时间", unit("秒"), { values: [5, 9, 15, 30] }),
  field("toast.sessionTokens", "会话 Token 行", SHOW.tokensLine),
  runsOutField("toast", "行之后"),
  ...COLOR_FIELDS.slice(0, 4),
  field("colors.levelBy", "进度条颜色跟随", SHOW.levelBy, {
    note: "消耗速度与均匀使用比较；无重置或前 10% 内时回退为剩余配额",
  }),
  field("colors.warningBelow", "「所剩不多」低于", percentLeft, {
    values: THRESHOLDS,
    choices: warningChoices,
  }),
  field("colors.lowBelow", "「即将耗尽」低于", percentLeft, {
    values: THRESHOLDS,
    choices: lowChoices,
  }),
  ...COLOR_FIELDS.slice(4),
  field("layout.bar", "进度条样式", SHOW.bar, {
    group: "进度条",
    note: "圆角端点需要 Nerd Font 或 Powerline 字体。方块与阴影在任何字体下都可用。",
  }),
  field("layout.barWidth", "进度条宽度", SHOW.barWidth, {
    values: ["fill", 4, 6, 8, 10, 12],
    ...LAYOUT,
  }),
  field("layout.evenUse", "均匀使用标记", SHOW.onOff, {
    note: "┃ 标记均匀消耗位置，限额页签同样显示",
  }),
  field("layout.indent", "行缩进", SHOW.indent, {
    group: "间距",
    values: [0, 1, 2, 3],
    ...LAYOUT,
  }),
  field("layout.labelWidth", "标签宽度", unit("列"), {
    note: "行名称的最大长度",
    values: [6, 8, 10, 12],
    ...LAYOUT,
  }),
  field("layout.providerGap", "服务商之间", SHOW.gap, { values: [0, 1, 2], ...LAYOUT }),
  field("layout.separator", "分隔符", SHOW.separator, {
    group: "状态行",
    values: [" · ", " | ", " / ", "  "],
  }),
  field("words.percent", "百分比与进度条", SHOW.percent, {
    ...ALL_PLACES,
    group: "用词",
    preset: "words",
    note: "同时设置进度条方向、均匀使用标记与面板标题",
  }),
  field("words.reset", "重置时间", SHOW.reset, {
    ...ALL_PLACES,
    note: "限额页签始终显示精确时间",
    preset: "words",
  }),
  field("words.resetDecimals", "小数位", SHOW.decimals, {
    ...ALL_PLACES,
    note: "仅小数重置样式",
    values: [0, 1, 2],
  }),
  field("words.rowNames", "行名称", SHOW.rowNames, {
    ...ALL_PLACES,
    note: "自定义名称保持不变；限额页显示完整名称",
    preset: "words",
  }),
  field("words.detail", "额外行", SHOW.rows, { ...ALL_PLACES, group: "显示内容" }),
  field("words.onlyCurrentModel", "显示的服务商", SHOW.models, ALL_PLACES),
  field("words.customProviderPrefix", "自定义服务商前缀", SHOW.onOff, {
    ...ALL_PLACES,
    note: "名称冲突或部分错误时保留",
  }),
  field("words.sessionTokens", "会话 Token 统计", SHOW.tokens, ALL_PLACES),
  field("providers.cursor.plan", "套餐", cursorPlan, {
    ...CURSOR,
    note: "包含的 API 额度按百分比显示",
  }),
  field("providers.cursor.includedApiUsd", "包含的 API 额度", usd("按套餐"), {
    ...CURSOR,
    note: "留空使用套餐额度",
    placeholder: "美元金额",
  }),
  field("providers.cursor.billingCycleStartDay", "账单日", SHOW.day, {
    ...CURSOR,
    note: "留空使用自然月",
    placeholder: "1-28 的日期",
  }),
  field("providers.opencode.monthlyLimitUsd", "月度预算", usd("按 Console"), {
    provider: "opencode",
    note: "留空使用 Console 预算",
    placeholder: "美元金额",
  }),
  field("providers.openai.codexCliSource", "Codex CLI 配额", SHOW.onOff, {
    provider: "openai",
    note: "使用 Codex CLI 登录访问 ChatGPT；多个 OpenAI 登录需要匹配账户",
  }),
  field("providers.openai.resetCredits", "限额重置", SHOW.onOff, {
    provider: "openai",
    note: "显示手动重置，并在仍有重置时检查过期日期",
  }),
  field("providers.checking.minIntervalMs", "检查新数据", SHOW.minutes, {
    group: "检查",
    values: [1, 2, 5, 10, 15, 30].map((count) => count * MINUTE_MS),
  }),
  // Unset (null), each provider waits its own time; set, every provider waits that long.
  field("providers.checking.requestTimeoutMs", "慢服务商放弃等待", SHOW.timeout, {
    values: [null, 5_000, 8_000, 12_000, 20_000, 30_000],
  }),
  field("providers.checking.waitForQuotaReset", "模型触达限额时", SHOW.limitHit, {
    note: "等待至重置后 1 分钟，最长 5 小时",
  }),
  field(
    "providers.pricing.source",
    "定价来源",
    named({ auto: "最新列表", bundled: "仅内置列表", runtime: "仅已下载列表" }),
    { group: "Token 定价" },
  ),
  field("providers.pricing.autoRefreshDays", "下载新定价", SHOW.days, {
    values: [1, 7, 30],
  }),
  field("providers.pricing.refreshConnectedProviders", "已连接服务商的定价", SHOW.onOff, {
    note: "通过 models.dev 本地匹配；需要最新或已下载的定价",
  }),
];

/** A line that sets the lines marked with its name in one step. */
export type Preset = {
  tab: SettingsTab;
  title: string;
  /** What it sets, after "sets": the lines by their titles or their group's heading. */
  drives: string;
  /**
   * The line it sits above, taking that line's heading; without one it is the page's first,
   * under "Preset".
   */
  before?: string;
  /** The values of each choice, by path. */
  choices: Record<string, Record<string, FieldValue>>;
};

export const PRESETS: Record<PresetName, Preset> = {
  layout: {
    tab: "layout",
    title: "布局预设",
    drives: "进度条宽度与 3 个间距设置",
    choices: PRESET_CHOICES.layout,
  },
  toast: {
    tab: "toast",
    title: "通知显示时机",
    drives: "「显示时机」下的 5 个设置",
    choices: PRESET_CHOICES.toast,
  },
  colors: {
    tab: "colors",
    title: "颜色预设",
    drives: "所有颜色设置",
    choices: PRESET_CHOICES.colors,
  },
  words: {
    tab: "layout",
    title: "用词风格",
    drives: "百分比、重置时间与行名称",
    before: "words.percent",
    choices: PRESET_CHOICES.words,
  },
};

/** A typed number the server takes for the field ("$" allowed); null for nothing typed. */
export function typedNumber(field: Field, text: string): FieldValue {
  const trimmed = text.trim().replace(/^\$/u, "");
  if (!trimmed) return null;
  const value = Number(trimmed);
  return checkSetting(field.path, value).issues.length === 0 ? value : undefined;
}

/** A typed "#89b4fa" (the # is optional); nothing typed puts the theme's color back. */
export function typedColor(settings: DisplaySettings, field: Field, text: string): DisplaySettings {
  const hex = text.trim().replace(/^#/u, "").toLowerCase();
  if (hex && !/^[0-9a-f]{6}$/u.test(hex)) return settings;
  return setIn(settings, field.path.split("."), hex ? `#${hex}` : undefined);
}

/** Desktop's own settings in the TUI's surface groups: no TUI tab shows or resets them. */
const DESKTOP_KEYS: ReadonlySet<string> = new Set([
  "statusLine.strip",
  "statusLine.withSidePanel",
  "statusLine.composerPill",
]);

/**
 * The settings a tab's reset puts back to their defaults: its lines. A surface tab resets every
 * setting of its surface, its order, hidden rows, switch and preferred windows too; row names
 * and Desktop's own settings stay.
 */
export function resetKeys(tab: SettingsTab): string[] {
  return isSurfaceTab(tab)
    ? keysUnder(tab)
        .filter((key) => key !== "names")
        .map((key) => `${tab}.${key}`)
        .filter((key) => !DESKTOP_KEYS.has(key))
    : FIELDS.filter((field) => field.tab === tab).map((field) => field.path);
}

/** Settings received through the RPC, with this window's draft on top. */
export type DisplayStore = ReturnType<typeof createFileDisplay>;

export function createFileDisplay(server: import("./server-settings.js").ServerSettings) {
  const shown = () => {
    const settings = defaultSettings();
    for (const key of Object.keys(SETTINGS_SCHEMA)) {
      if (key !== "version") {
        const value = server.value(key);
        if (value !== undefined) setPath(settings, key, value);
      }
    }
    return settings;
  };
  return {
    server,
    shown,
    edit(change: (settings: DisplaySettings) => DisplaySettings): void {
      for (const diff of diffSettings(shown(), change(shown()))) server.set(diff.key, diff.after);
    },
  };
}
