import { t } from "../gui/i18n.js";
import { resetKeys, SECTIONS } from "../gui/settings-model.js";
import type { SettingRule } from "../settings/display.js";
import { inspector, type Part } from "../tui/window/studio-model.js";
import { COLOR_ROLES, PRESET_CHOICES, presetChoice, type PresetName } from "../view/presets.js";
import type { Editors } from "./controls.js";
import type { RuneNode, RuneView } from "./host-types.js";
import { selectedItem, windowControl } from "./settings-tree.js";
import { preview } from "./studio-preview.js";
import { createStudio, studioFor, type Studio } from "./studio-state.js";
import type { Screen } from "./surfaces.js";
import { ui } from "./theme.js";

const titles = {
  sidebar: "侧栏",
  collapsed: "折叠态",
  statusLine: "状态行",
  toast: "浮动提示",
};
const parts: Record<Part, string> = {
  title: "面板标题",
  bar: "进度条",
  empty: "空进度条",
  provider: "服务商",
  account: "账户",
  label: "行标签",
  percent: "百分比",
  reset: "重置时间",
  value: "余额",
  error: "错误",
  separator: "分隔符",
  arrows: "滚动箭头",
  statusName: "服务商",
  runsOut: "耗尽",
  gap: "服务商间距",
  session: "会话 Token",
  good: "余量充裕",
  warning: "警告",
  low: "偏低",
};
const button = (text: string, onPress: () => void, key?: string) =>
  ui.button({ text, onPress, key, variant: "ghost", size: "small" });

function preset(s: Studio, name: PresetName, rules: Record<string, SettingRule>, anchor?: string) {
  const key = "preset." + name;
  const draft = s.state.draft()!;
  const choices = PRESET_CHOICES[name];
  return ui.settingsRow(
    {
      id: anchor ?? key,
      title: name === "layout" ? "布局预设" : name === "words" ? "文字预设" : t(key),
    },
    ui.select({
      key,
      label: t(key),
      value: presetChoice(name, draft.value),
      placeholder: t("settings.custom"),
      maxW: 150,
      options: Object.keys(choices).map((value) => ({ value, label: t(key + "." + value) })),
      onChange: ({ value }) =>
        s.state.edit(() => {
          if (!Object.hasOwn(choices, value)) return;
          for (const [path, next] of Object.entries(choices[value])) {
            if (!rules[path]) continue;
            s.state.invalid.delete(path);
            draft.set(path, next);
          }
        }),
    }),
  );
}

function overview(s: Studio) {
  const { surface, placement } = s;
  const nodes: RuneNode[] = [];
  if (surface !== "sidebar" && placement.providers.length) {
    const title = "编辑服务商";
    nodes.push(
      ui.settingsRow(
        { id: "choose.provider", title },
        ui.select({
          key: "choose.provider",
          label: title,
          placeholder: "选择…",
          maxW: 150,
          options: placement.providers.map((value) => ({
            value,
            label: s.lines.find((line) => line.id === value)?.label ?? value,
          })),
          onChange: ({ value }) =>
            s.select({
              part: surface === "statusLine" ? "statusName" : "provider",
              item: { kind: "provider", id: value },
            }),
        }),
      ),
    );
  }
  return nodes;
}

export function customize(
  screen: Screen,
  editors: Editors,
  view: RuneView,
  rules: Record<string, SettingRule>,
  actions: RuneNode,
  field: (key: string, anchor?: string) => RuneNode,
  target?: string,
) {
  const s = createStudio(screen, rules, target);
  const { studio, surface, state } = s;
  const { selection } = studio;
  const section = SECTIONS.find((section) => section.editor === surface)!;
  function reset(keys: readonly string[]) {
    state.edit(() => {
      for (const key of keys) {
        if (!rules[key]) continue;
        state.invalid.delete(key);
        state.draft()!.reset(key);
      }
    });
  }
  const toolbar = ui.row({ gap: 6, align: "center", justify: "between", w: "full", wrap: true }, [
    ui.row(
      { gap: 4 },
      (["sidebar", "statusLine", "toast"] as const).map((key) =>
        ui.pill({
          key: "surface." + key,
          text: titles[key],
          pressed: key === (surface === "collapsed" ? "sidebar" : surface),
          onPress: () => state.navigate(studioFor(key, studio.preview)),
        }),
      ),
    ),
    ui.row({ gap: 4, align: "center" }, [
      button("所有颜色", () => s.navigate({ selection: { state: "colors" } })),
      button(
        "重置" + titles[surface],
        () => {
          reset([...resetKeys(section, rules), surface + ".show"]);
          s.overview();
        },
        "reset." + surface,
      ),
      actions,
    ]),
  ]);
  // Search scrolls to settingsRow ids. Reuse the first real control so
  // section hits need no empty settings row above the toolbar.
  const anchor =
    target === "studio" ||
    target === "editor." + surface ||
    (target?.startsWith("section.") &&
      SECTIONS.some(
        (section) =>
          "section." + section.id === target &&
          (section.editor || section.preset || section.id === "places"),
      ))
      ? target
      : undefined;
  let title: string = titles[surface];
  const rows: RuneNode[] = [];
  function fields(keys: readonly string[]) {
    for (const key of keys) if (rules[key]) rows.push(field(key));
  }
  if (selection.state === "overview") {
    if (rules[surface + ".show"]) rows.push(field(surface + ".show", anchor));
    if (section.preset) rows.push(preset(s, section.preset, rules));
    rows.push(...windowControl(s), ...overview(s));
    fields(section.keys);
    if (surface === "sidebar") {
      fields([
        "layout.providerGap",
        "words.detail",
        "words.onlyCurrentModel",
        "words.customProviderPrefix",
      ]);
      rows.push(preset(s, "layout", rules), preset(s, "words", rules));
    } else if (surface === "statusLine")
      fields(["layout.separator", "words.onlyCurrentModel", "words.customProviderPrefix"]);
  } else {
    title =
      selection.state === "colors"
        ? "所有颜色"
        : selection.target.item?.kind === "divider"
          ? "分隔线"
          : parts[selection.target.part];
    if (selection.state === "colors") {
      const keys = COLOR_ROLES.map((role) => "colors." + role);
      rows.push(
        preset(s, "colors", rules, anchor),
        ui.settingsRow(
          { id: "reset.colors", title: "颜色" },
          button("重置为 OpenCode 主题", () => reset(keys)),
        ),
      );
      fields(keys);
    } else {
      const { part, item } = selection.target;
      if (
        item &&
        (item.kind === "divider" ||
          part === "label" ||
          part === "provider" ||
          part === "statusName")
      )
        rows.push(...selectedItem(s, item, editors));
      if (surface !== "toast") fields(inspector(part, surface));
    }
  }
  const heading = ui.row({ align: "center", gap: 8 }, [
    ui.text(title, { size: 13, lineHeight: 16, weight: "medium" }),
    ...(selection.state === "overview" ? [] : [button("← 总览", s.overview)]),
  ]);
  return ui.col({ w: "full", gap: 10, key: "studio" }, [
    toolbar,
    ui.row({ w: "full", align: "start", gap: 16, wrap: true }, [
      preview(s, editors, view),
      ui.col({ key: "inspector", w: 288, minW: 288, grow: 1, shrink: true, gap: 12 }, [
        heading,
        ui.settingsList({ key: "inspector.rows", w: "full" }, rows),
      ]),
    ]),
  ]);
}
