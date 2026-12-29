import { ALL_PROVIDERS, WINDOWS } from "../../core/windows.js";
import { CHANGED_SINCE_REVIEW } from "../../settings/schema.js";
import {
  COLOR_NAMES,
  FIELDS,
  isSurfaceTab,
  PRESETS,
  presetLabel,
  presetChoice,
  presetValues,
  resetKeys,
  setIn,
  stepIn,
  typedColor,
  typedNumber,
} from "../display.js";
import { foundProviderIds, isTicked, PROVIDERS_KEY, withTick } from "../server-settings.js";
import { namedColor, roleColor } from "../theme.js";
import { activateLine, stepLine } from "./option-line.js";
import { surfaceEditor } from "./surface-editor.js";
/** The id of a surface page's switch line. */
export const SWITCH_ID = "surface";
/** Selection id of a tree line; a row id could equal a setting's path. */
export function lineKey(id) {
  return `line:${id}`;
}
/**
 * Reset tab or Reset page: every line of `tab` back to its default in the draft, so Save
 * removes them from settings.jsonc. On Providers the switched-off providers too, and each
 * custom provider switch goes back to its saved state.
 */
export function resetPage(server, tab) {
  for (const key of resetKeys(tab)) server.reset(key);
  if (tab !== "providers") return;
  server.reset(PROVIDERS_KEY);
  server.discardSwitches();
}
/** A window choice as its ‹ › shows it: "剩余最少", "5h", … */
export function windowTitle(choice) {
  return choice === "lowest" ? "剩余最少" : WINDOWS[choice].short;
}
/**
 * `tab`'s page over the draft and the quota snapshot. `refocus` gives the window the keyboard
 * again after OpenCode's light/dark switch took it.
 */
export function settingsPage(input) {
  const { tab, draft, snapshot, host, refocus } = input;
  const server = draft.server;
  const shown = () => draft.shown();
  const lineValue = (path) => server.value(path);
  const surface = isSurfaceTab(tab) ? tab : undefined;
  /** The page's tree and its edits; undefined on a page without a surface. */
  const editor = surface && surfaceEditor(surface, snapshot);
  function setValues(values) {
    for (const [path, value] of Object.entries(values)) server.set(path, value);
  }
  /** What typing into a line does: a color for a color line, a number for a server number. */
  function typedValue(field, role) {
    if (role) {
      return {
        placeholder: "#rrggbb",
        hint: "输入颜色如 #89b4fa 后按回车 · 不输入直接回车 = 使用主题颜色 · esc 停止",
        apply: (text) => draft.edit((settings) => typedColor(settings, field, text)),
      };
    }
    const placeholder = field.placeholder;
    if (!placeholder) return undefined;
    return {
      placeholder,
      hint: `输入 ${placeholder} 后按回车 · 不输入直接回车 = ${field.show(null)} · esc 停止`,
      apply: (text) => {
        const value = typedNumber(field, text);
        if (value !== undefined) server.set(field.path, value);
      },
    };
  }
  /** A field's line: ‹ › step through its values, or you type one. */
  function fieldLine(field) {
    const role = field.color ? field.path.slice("colors.".length) : undefined;
    const value = () => (server.unset(field.path) ? null : lineValue(field.path));
    return {
      id: field.path,
      group: field.group,
      title: field.title,
      depth: field.provider ? 1 : 0,
      value: () => field.show(value()),
      cycle:
        field.values.length > 0
          ? (delta) => {
              const values = field.choices?.(shown()) ?? field.values;
              setValues({ [field.path]: stepIn(values, value(), delta) });
            }
          : undefined,
      typed: typedValue(field, role),
      note: () =>
        field.preset && presetChoice(field.preset, lineValue) !== undefined
          ? "来自预设"
          : (field.note ?? ""),
      swatches: role ? () => [roleColor(host.theme, shown(), role, 60)] : undefined,
    };
  }
  function presetLine(name) {
    const choice = () => presetChoice(name, lineValue);
    return {
      id: `preset.${name}`,
      title: PRESETS[name].title,
      value: () => presetLabel(choice()),
      cycle: (delta) => setValues(presetValues(name, choice(), delta)),
      note: () => `设置：${PRESETS[name].drives}`,
    };
  }
  /** OpenCode's own theme list and light/dark switch; quota's colors follow them. */
  function themeLines() {
    return [
      {
        id: "theme",
        group: "OpenCode 主题",
        title: "主题",
        value: () => "打开主题列表",
        run: () => host.keymap.dispatch("theme.switch"),
        swatches: () => COLOR_NAMES.map((name) => namedColor(host.theme, name)),
        note: () => "↑↓ 实时预览各主题 · 回车采用 · esc 还原",
      },
      {
        id: "themeMode",
        title: "浅色或深色",
        value: () => host.themeMode ?? "深色",
        cycle: () => {
          host.keymap.dispatch("theme.switch_mode");
          // OpenCode's switch also closes its dialogs, which gives the keyboard to whatever had
          // it before the last dialog opened (the message box); take it back after that.
          setTimeout(refocus, 50);
        },
        note: () => "部分主题只有一种",
      },
    ];
  }
  /**
   * A custom provider's switch, its web address and the key it would send; marked when the server
   * would not switch it on because it changed since the window showed it.
   */
  function customLine(entry, first) {
    const on = () => server.customOn(entry.id);
    const request = entry.request;
    const changed = server.changedSinceReview(entry.id);
    const where = !request
      ? "本地估算：不发送任何数据"
      : request.insecure
        ? `${request.url}  纯 http：密钥明文传输`
        : request.url;
    return {
      id: `custom.${entry.id}`,
      group: first ? "自定义服务商（在 settings.jsonc 中添加）" : undefined,
      gap: !first,
      title: entry.label,
      value: () => (on() ? "开" : "关"),
      cycle: () => server.switchCustom(entry.id, !on()),
      note: () => (changed ? `${CHANGED_SINCE_REVIEW} · ${where}` : where),
      warning: changed || request?.insecure,
      detail: request ? `密钥：${request.key}` : undefined,
    };
  }
  /**
   * The custom providers' switches (on top: an agent sends the user here to switch one on), which
   * providers quota checks (ticks, with Cursor's and OpenCode Zen's settings nested; the ones
   * quota found first), then the other groups.
   */
  function providerLines() {
    const loaded = server.saved();
    if (!loaded) return [];
    const found = foundProviderIds(snapshot);
    const off = () => server.value(PROVIDERS_KEY);
    const savedOff = loaded.values[PROVIDERS_KEY];
    const ordered = [
      ...loaded.providers.filter(({ id }) => found.includes(id)),
      ...loaded.providers.filter(({ id }) => !found.includes(id)),
    ];
    const ticks = ordered.flatMap(({ id, label }) => {
      const ticked = isTicked(off(), id);
      const tick = {
        id: `provider.${id}`,
        group: id === ordered[0]?.id ? "启用哪些服务商" : undefined,
        title: `${ticked ? "[x]" : "[ ]"} ${label}`,
        tick: true,
        warning: true,
        // The tick says on or off; only a saved tick quota can't use says more (a tick not
        // saved yet is not checked yet).
        value: () =>
          ticked && isTicked(savedOff, id) && snapshot && !found.includes(id) ? "未生效" : "",
        cycle: () => server.set(PROVIDERS_KEY, withTick(off(), id, !ticked)),
      };
      const nested = FIELDS.filter(
        (field) =>
          field.provider === id && (ticked || input.reveal === true || input.reveal === field.path),
      );
      return [tick, ...nested.map(fieldLine)];
    });
    return [
      ...loaded.custom.map((entry, index) => customLine(entry, index === 0)),
      ...ticks,
      ...FIELDS.filter((field) => field.tab === "providers" && !field.provider).map(fieldLine),
    ];
  }
  /**
   * Collapsed's and Status line's window for every provider without its own pick in the list
   * below. ‹ › step through lowest and the windows the providers have.
   */
  function allProvidersLine(place) {
    const current = () => shown()[place].window[ALL_PROVIDERS] ?? "lowest";
    const choices = () => {
      const found = new Set(
        (snapshot?.providers ?? []).flatMap((provider) =>
          provider.rows.flatMap((row) =>
            row.window && row.percentRemaining !== undefined ? [row.window] : [],
          ),
        ),
      );
      const windows = Object.keys(WINDOWS).filter(
        (window) => found.has(window) || window === current(),
      );
      return ["lowest", ...windows];
    };
    return {
      id: `${place}.window.${ALL_PROVIDERS}`,
      group: "时间窗口",
      title: "所有服务商",
      value: () => windowTitle(current()),
      cycle: (delta) => {
        const next = stepIn(choices(), current(), delta);
        draft.edit((settings) =>
          setIn(settings, [place, "window", ALL_PROVIDERS], next === "lowest" ? undefined : next),
        );
      },
      note: () => "下方单独设置优先；未设置的服务商显示剩余最少的一项",
    };
  }
  /**
   * The page's option lines. A preset sits above the line it names, under that line's heading,
   * or else first, under "Preset". None until the saved settings arrive.
   */
  function optionLines() {
    if (tab === "providers") return providerLines();
    if (!server.saved()) return [];
    const presets = Object.keys(PRESETS).filter((name) => PRESETS[name].tab === tab);
    const fields = FIELDS.filter((field) => field.tab === tab).flatMap((field) => {
      const line = fieldLine(field);
      const preset = presets.find((name) => PRESETS[name].before === field.path);
      return preset
        ? [
            { ...presetLine(preset), group: line.group },
            { ...line, group: undefined },
          ]
        : [line];
    });
    return [
      ...presets
        .filter((name) => PRESETS[name].before === undefined)
        .map((name) => ({ ...presetLine(name), group: "预设" })),
      ...(tab === "colors" ? themeLines() : []),
      ...fields,
      ...(tab === "collapsed" || tab === "statusLine" ? [allProvidersLine(tab)] : []),
    ];
  }
  const options = optionLines();
  const optionById = (id) => options.find((line) => line.id === id);
  /**
   * The tree line id of a selection id; undefined for any other line, and for a line the tree no
   * longer has (its provider left the snapshot). The time only changes the lines' texts.
   */
  const treeId = (id) =>
    editor?.lines(shown(), Date.now()).find((line) => lineKey(line.id) === id)?.id;
  return {
    surface: surface,
    editor,
    options,
    /** The surface's providers (and rows) as `nowMs` shows them; none without a surface. */
    tree(nowMs) {
      return editor?.lines(shown(), nowMs) ?? [];
    },
    /** The selection ids, top to bottom: the surface switch, the options, then `tree`'s lines. */
    ids(tree) {
      return [
        ...(surface ? [SWITCH_ID] : []),
        ...options.map((line) => line.id),
        ...tree.map((line) => lineKey(line.id)),
      ];
    },
    /** ←/→ or ‹ ›: the line's next or previous value, or a provider's next or previous window. */
    step(id, delta) {
      const option = optionById(id);
      const line = treeId(id);
      if (option) stepLine(option, delta);
      else if (editor && line !== undefined) draft.edit(editor.cycleWindow(line, delta));
    },
    /**
     * Space or enter: flip the surface switch, run a button, the next value, or show or hide a
     * tree line. "type" when the line takes typing instead.
     */
    activate(id) {
      const option = optionById(id);
      const line = treeId(id);
      if (id === SWITCH_ID && editor) draft.edit(editor.toggleSurface());
      else if (option) return activateLine(option);
      else if (editor && line !== undefined) draft.edit(editor.toggleHidden(line));
      return undefined;
    },
    reset() {
      resetPage(server, tab);
    },
  };
}
/** Build from real page lines so selection ids, current values and the tree stay in sync. */
export function pageSearchItems(info, page, shown, nowMs) {
  const { tab, title: section } = info;
  const items = [];
  if (page.surface && info.switchTitle) {
    items.push({
      tab,
      section,
      id: SWITCH_ID,
      key: `${page.surface}.show`,
      title: info.switchTitle,
      value: shown[page.surface].show ? "开" : "关",
    });
  }
  let group = "";
  for (const line of page.options) {
    group = line.group ?? group;
    const field = FIELDS.find((item) => item.path === line.id);
    const keywords = [group, ...(field?.values.map(field.show) ?? [])];
    if (field?.provider) {
      const parent = page.options.find((item) => item.id === `provider.${field.provider}`);
      if (parent) keywords.push(parent.title.slice(4));
    }
    if (line.tick) keywords.push(PROVIDERS_KEY, line.id.slice("provider.".length));
    if (line.id.startsWith("custom.")) keywords.push("providers.custom");
    items.push({
      id: line.id,
      key: line.id,
      tab,
      section,
      title: line.tick ? line.title.slice(4) : line.title,
      value: line.value(),
      description: field?.note ?? line.note?.(),
      keywords,
    });
  }
  for (const line of page.tree(nowMs)) {
    items.push({
      id: lineKey(line.id),
      tab,
      section,
      key: line.id,
      title: line.label,
      value: line.hidden ? "已隐藏" : "已显示",
      keywords: [line.providerId],
    });
  }
  return items;
}
//# sourceMappingURL=settings-page.js.map
