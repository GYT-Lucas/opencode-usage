import { use as _$use } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { batch, createMemo, createSignal, For, Show } from "solid-js";
import { ALL_PROVIDERS } from "../../core/windows.js";
import { SIDEBAR_DIVIDER_ID } from "../../settings/display.js";
import { columnsOf } from "../../view/columns.js";
import { fit } from "../../view/format.js";
import { COLOR_ROLES, PRESET_CHOICES, presetLabel } from "../../view/presets.js";
import { segmentColor } from "../theme.js";
import { toastRoom } from "../toasts.js";
import { activateLine } from "./option-line.js";
import { resetPage, windowTitle } from "./settings-page.js";
import { studioButtons } from "./studio-buttons.js";
import { regionAt, regionId, studioCanvas } from "./studio-canvas.js";
import { FIELD_NAMES, GUIDES, studioColumns } from "./studio-layout.js";
import {
  flipPanel,
  hideItem,
  inspector,
  offlineIds,
  placeItem,
  PREVIEWS,
  switchSurface,
  TRIGGERS,
} from "./studio-model.js";
import { surfaceEditor } from "./surface-editor.js";
const TITLES = {
  sidebar: "侧栏",
  collapsed: "折叠栏",
  statusLine: "状态行",
  toast: "通知",
};
const PARTS = {
  bar: "进度条",
  statusName: "服务商",
  provider: "服务商",
  account: "账户",
  label: "行标签",
  gap: "服务商间距",
  runsOut: "耗尽倒计时",
  value: "余额",
  reset: "重置时间",
  title: "面板标题",
  percent: "百分比",
  separator: "分隔符",
  arrows: "箭头",
  error: "错误",
  empty: "进度条空白",
  session: "会话",
};
/** Labels for the internal preview names (`PREVIEWS`), which drive the simulation logic. */
const PREVIEW_LABELS = {
  Live: "实时",
  Warning: "警告",
  Low: "偏低",
  Error: "错误",
};
const SWITCH = (on) => (on ? "[─●]" : "[○─]");
const EMPTY = {
  serverId: "",
  revision: 0,
  version: 6,
  generatedAtMs: 0,
  resetNotices: [],
  providers: [],
};
export function createStudio(props) {
  const { studio, update, mode, enter, selected, select, display } = props;
  const surface = () => studio().surface;
  const target = () => studio().target;
  const status = () => surface() === "statusLine";
  const settings = createMemo(display.shown);
  const editor = createMemo(() => surfaceEditor(surface(), props.snapshot()));
  const lines = createMemo(() => editor().lines(settings(), props.now()));
  const theme = () => props.api.theme;
  const accent = () => theme().text.action.primary.selected;
  const drawer = createMemo(() => {
    const current = mode();
    return current.state === "rename" || current.state === "confirm"
      ? current.back.state
      : current.state;
  });
  const columns = createMemo(() => {
    const available = Math.max(1, props.width() - 6);
    const { width: limit, position } = settings().statusLine;
    const above = position === "above";
    const measured = above ? props.measured().above : props.measured().statusLine;
    const content =
      surface() === "toast"
        ? toastRoom(props.api.renderer.width || props.width())
        : status()
          ? Math.min(measured || available, limit ? limit - (above ? 0 : 1) : available)
          : props.measured().sidebar;
    return studioColumns(props.width(), content);
  });
  const canvas = createMemo(() =>
    studioCanvas(props.snapshot() ?? EMPTY, settings(), studio(), columns().canvas, props.now()),
  );
  const regions = createMemo(() => canvas().rows.flatMap((row) => row.regions));
  const focus = () => regions().find((region) => regionId(region) === selected());
  const options = createMemo(() => [
    ...props.page("layout").options,
    ...props.page("colors").options,
    ...props.page(surface()).options,
  ]);
  const option = (id) => options().find((line) => line.id === id);
  const compact = () => surface() === "collapsed" || status();
  const provider = () => {
    const item = target().item;
    return item?.kind === "provider" ? item.id : canvas().placement.providers[0];
  };
  function browse(id) {
    enter({
      state: "browse",
    });
    select(id);
  }
  function show(next) {
    update(switchSurface(studio(), next));
    browse(next === "sidebar" || next === "collapsed" ? "title" : "tab:" + next);
    props.scroll()?.scrollTo(0);
  }
  function flip() {
    const next = flipPanel(studio());
    if (selected() === "title")
      next.target = {
        part: "title",
      };
    update(next);
    browse("title");
  }
  function inspect(region) {
    browse(regionId(region));
    update({
      ...studio(),
      start: canvas().start,
      target: {
        item: region.item,
        part: region.part,
      },
    });
  }
  function place(source, destination) {
    const before = settings();
    const after = placeItem(before, surface(), canvas().placement, source, destination);
    if (before === after) return;
    display.edit(() => after);
    if (source.kind === "divider" || source.kind === "insert") {
      const next = after.sidebar.providerOrder;
      const old = before.sidebar.providerOrder;
      const slot = next.findIndex(
        (id, i) =>
          id === SIDEBAR_DIVIDER_ID &&
          !old.some((value, j) => value === id && old[j + 1] === next[i + 1]),
      );
      if (slot >= 0) {
        browse("divider:" + slot);
        update({
          ...studio(),
          target: {
            part: "separator",
            item: {
              kind: "divider",
              slot,
            },
          },
        });
      }
    }
  }
  function hide(item) {
    display.edit(hideItem(surface(), item));
    browse(item.kind === "divider" ? "insert" : "restore:" + item.id);
    update({
      ...studio(),
      target: {
        part: "overview",
      },
    });
  }
  function toggle(path) {
    display.server.set(path, !display.server.value(path));
  }
  function extra(part) {
    return surface() + "." + (part === "session" ? "sessionTokens" : "runsOut");
  }
  function remove() {
    const region = focus();
    if (region?.item) hide(region.item);
    else if (region?.part === "session" || region?.part === "runsOut") toggle(extra(region.part));
  }
  function type(id = selected()) {
    const field = option(id)?.typed;
    if (field) return props.type(id, field);
    const item = focus()?.item;
    if (item?.kind !== "row") return;
    const rename = editor().rename(item.id);
    if (rename)
      props.type(id, {
        ...rename,
        placeholder: "",
        apply: (text) => display.edit(rename.apply(text)),
      });
  }
  const mainSurface = () => (surface() === "collapsed" ? "sidebar" : surface());
  const overview = () =>
    target().part === "overview" && drawer() !== "colors" && drawer() !== "presets";
  function toOverview() {
    update({
      ...studio(),
      target: {
        part: "overview",
      },
    });
    browse(mainSurface() + ".show");
    props.scroll()?.scrollTo(0);
  }
  const tabs = createMemo(() =>
    ["sidebar", "statusLine", "toast"].map((key) => ({
      id: "tab:" + key,
      label: TITLES[key],
      muted: true,
      active: mainSurface() === key,
      run: () => show(key),
    })),
  );
  const toolbar = createMemo(() => [
    {
      id: "colors",
      label: "全部颜色",
      active: drawer() === "colors",
      run: () => {
        if (drawer() === "colors") return toOverview();
        enter({
          state: "colors",
        });
        props.scroll()?.scrollTo(0);
      },
    },
    {
      id: "reset",
      label: "重置" + TITLES[mainSurface()],
      muted: true,
      run: () => {
        resetPage(display.server, surface());
        toOverview();
      },
    },
  ]);
  const heading = createMemo(() => {
    if (!overview())
      return [
        {
          id: "overview",
          label: "← 总览",
          active: true,
          run: toOverview,
        },
      ];
    const key = mainSurface();
    const on = settings()[key].show;
    return [
      {
        id: key + ".show",
        label: "显示  " + SWITCH(on),
        active: on,
        run: () => toggle(key + ".show"),
      },
    ];
  });
  const simulations = createMemo(() =>
    PREVIEWS.map((preview) => ({
      id: "preview:" + preview,
      label: PREVIEW_LABELS[preview] ?? preview,
      muted: true,
      active: studio().preview === preview,
      run: () =>
        update({
          ...studio(),
          preview,
        }),
    })),
  );
  function fields(ids) {
    return ids.flatMap((id) => {
      const line = option(id);
      if (!line) return [];
      const current = display.server.value(id);
      const toggle =
        typeof current === "boolean" && id !== "layout.evenUse" && id !== "words.onlyCurrentModel"
          ? current
          : undefined;
      const value =
        toggle !== undefined
          ? SWITCH(toggle)
          : id === "theme"
            ? "打开主题列表 ▸ "
            : id === "layout.evenUse"
              ? current
                ? "开"
                : "关"
              : line.value();
      return [
        {
          id,
          label:
            id === "layout.providerGap" && columns().right < 42
              ? "服务商间距"
              : (FIELD_NAMES[id] ?? line.title),
          value,
          toggle,
          option: line,
          cycle: line.cycle,
        },
      ];
    });
  }
  const panel = createMemo(() =>
    !overview() || mainSurface() !== "sidebar"
      ? []
      : [
          {
            id: "panel",
            muted: true,
            run: flip,
            label: surface() === "sidebar" ? "点击 ▼ 配额 可切换展开/折叠" : "点击 ▶ 配额 展开侧栏",
          },
        ],
  );
  const switches = createMemo(() => {
    if (!overview()) return [];
    if (status()) {
      const on = studio().overflow === "simulate";
      return [
        ...fields(["statusLine.position"]),
        {
          id: "overflow",
          label: "溢出预览",
          value: SWITCH(on),
          toggle: on,
          run: () =>
            update({
              ...studio(),
              start: 0,
              overflow: on ? "natural" : "simulate",
            }),
        },
        ...fields(["statusLine.detail", "statusLine.width"]),
      ];
    }
    if (surface() === "collapsed") {
      const on = settings().collapsed.show;
      return [
        {
          id: "collapsed.show",
          label: "服务商行",
          value: SWITCH(on),
          toggle: on,
          run: () => toggle("collapsed.show"),
        },
      ];
    }
    if (surface() !== "toast") return [];
    return [
      {
        ...fields(["toast.layout"])[0],
        choices: ["grouped", "detailed"].map((layout) => ({
          id: "layout:" + layout,
          label: layout === "grouped" ? "分组" : "详细",
          active: settings().toast.layout === layout,
          run: () => display.server.set("toast.layout", layout),
        })),
      },
    ];
  });
  const tray = createMemo(() => {
    const hidden = settings()[surface()].hidden;
    const result = [];
    if (settings().layout.bar === "none")
      result.push({
        id: "showBars",
        label: "+ 进度条",
        run: () => display.server.reset("layout.bar"),
      });
    if (surface() === "sidebar")
      result.push({
        id: "insert",
        label: "+ 分隔线",
        active: true,
        run: () =>
          place(
            {
              kind: "insert",
            },
            1,
          ),
      });
    for (const id of hidden) {
      const line = lines().find((item) => item.id === id);
      const owner = line?.row
        ? lines().find((item) => item.id === line.providerId)?.label + " / "
        : "";
      result.push({
        id: "restore:" + id,
        label: "+ " + owner + (line?.label ?? id),
        muted: !line,
        run: () => {
          display.edit(editor().toggleHidden(id));
          browse("line:" + id);
        },
      });
    }
    for (const part of ["session", "runsOut"]) {
      if (part === "session" && compact()) continue;
      const path = extra(part);
      if (!display.server.value(path))
        result.push({
          id: "restore:" + path,
          label: part === "session" ? "+ 会话" : "+ 耗尽倒计时",
          run: () => toggle(path),
        });
    }
    return result;
  });
  const offline = createMemo(() => {
    const snapshot = props.snapshot();
    if (!snapshot) return [];
    const saved = settings()[surface()];
    return offlineIds(settings(), surface(), snapshot).filter(
      (id) =>
        saved.providerOrder.includes(id) ||
        Object.hasOwn(saved.rowOrder, id) ||
        (saved.hidden.includes(id) && !id.includes(".")),
    );
  });
  const windows = createMemo(() => {
    if (
      !compact() ||
      !["provider", "statusName"].includes(target().part) ||
      drawer() === "colors" ||
      drawer() === "presets"
    )
      return [];
    const id = provider();
    const line = lines().find((item) => item.id === id);
    if (!id || !line) return [];
    const choices = editor().windowChoices(id, settings());
    const picks = choices.map((choice) => ({
      id: "window:" + choice,
      label: windowTitle(choice),
      active: choice === line.window,
      run: () => display.edit(editor().pickWindow(id, choice)),
    }));
    const result = [];
    if (picks.length)
      result.push({
        id: "window",
        label: "显示时间窗口",
        choices: picks,
        cycle: (delta) => display.edit(editor().cycleWindow(id, delta)),
        run: () => display.edit(editor().cycleWindow(id, 1)),
      });
    if (surface() === "collapsed") {
      const rows = canvas().placement.rows.get(id) ?? [];
      const own = props.snapshot()?.providers.find((p) => p.providerId === id);
      if (rows.length > 1)
        rows.forEach((key, index) => {
          const cycle = (delta) =>
            place(
              {
                kind: "row",
                owner: id,
                id: key,
              },
              delta,
            );
          result.push({
            id: "row:" + key,
            label: "行 " + (index + 1),
            value: own?.rows.find((row) => row.id === key)?.label ?? key,
            cycle,
            run: () => cycle(index ? -1 : 1),
          });
        });
    }
    return result;
  });
  const overviewFields = createMemo(() => {
    if (!overview()) return [];
    if (status())
      return [
        switches()[0],
        ...switches().slice(2),
        switches()[1],
        ...fields([
          "statusLine.withSidebar",
          "statusLine.home",
          "statusLine.autoScrollSeconds",
          "statusLine.showPlan",
          "statusLine.runsOut",
          "statusLine.resetCredits",
          "statusLine.window." + ALL_PROVIDERS,
          "words.onlyCurrentModel",
          "words.customProviderPrefix",
        ]),
      ];
    if (surface() === "toast") {
      const open = studio().triggers === "open";
      return [
        ...switches(),
        ...fields(["preset.toast"]),
        {
          id: "triggers",
          label: "触发时机",
          value: open ? "折叠 ▾" : "展开 ▸",
          run: () =>
            update({
              ...studio(),
              triggers: open ? "closed" : "open",
            }),
        },
        ...fields([
          ...(open ? TRIGGERS : []),
          "toast.seconds",
          "toast.sessionTokens",
          "toast.runsOut",
        ]),
        {
          id: "test",
          label: "测试通知",
          value: "在 OpenCode 中显示 ↗",
          active: true,
          run: props.testToast,
        },
      ];
    }
    if (surface() === "collapsed")
      return [...switches(), ...fields(["collapsed.window." + ALL_PROVIDERS, "collapsed.runsOut"])];
    return fields([
      "sidebar.sessionTokens",
      "sidebar.showPlan",
      "sidebar.resetCredits",
      "sidebar.runsOut",
      "layout.providerGap",
      "preset.layout",
      ...(["words.onlyCurrentModel", "words.customProviderPrefix", "words.detail"].includes(
        selected(),
      )
        ? [selected()]
        : []),
    ]);
  });
  const context = createMemo(() => {
    if (drawer() === "colors")
      return [
        ...fields(["theme", "themeMode"]),
        {
          ...fields(["preset.colors"])[0],
          choices: Object.entries(PRESET_CHOICES.colors).map(([name, values]) => ({
            id: "preset:" + name,
            label: presetLabel(name),
            active: option("preset.colors")?.value() === name,
            run: () =>
              batch(() => {
                for (const [path, value] of Object.entries(values)) display.server.set(path, value);
              }),
          })),
        },
        {
          id: "themeReset",
          label: "重置为 OpenCode 主题",
          value: "›",
          active: true,
          run: () =>
            batch(() => {
              for (const role of COLOR_ROLES) display.server.reset("colors." + role);
            }),
        },
        ...fields(COLOR_ROLES.map((role) => "colors." + role)),
      ];
    if (drawer() === "presets") return fields(["preset.layout", "preset.words"]);
    const { part, item } = target();
    if (part === "overview") return overviewFields();
    const paths = inspector(part, surface()).filter(
      (id) =>
        id !== "words.resetDecimals" || settings().words.reset === "decimal" || selected() === id,
    );
    const result = [...windows(), ...fields(paths)];
    if (part === "label" && item?.kind === "row")
      result.unshift({
        id: "rename",
        label: "自定义名称",
        value: "重命名 ›",
        run: () => {
          browse("line:" + item.id);
          type();
        },
      });
    if (
      item?.kind === "divider" ||
      (item?.kind === "provider" && (part === "provider" || part === "statusName"))
    )
      result.push({
        id: "hide",
        label: item.kind === "divider" ? "移除分隔线" : "隐藏服务商",
        value: "×",
        run: () => hide(item),
      });
    return result;
  });
  const controls = createMemo(() =>
    [
      ...tabs(),
      ...toolbar(),
      ...simulations(),
      ...heading(),
      ...panel(),
      ...tray(),
      ...context(),
    ].flatMap((button) => [button, ...(button.choices ?? [])]),
  );
  function action(id, delta) {
    const button = controls().find((item) => item.id === id);
    if (button) {
      if (delta) return button.cycle?.(delta);
      if (button.run) button.run();
      else if (button.option && activateLine(button.option) === "type") type(id);
      return;
    }
    const region = focus();
    if (!region) return;
    if (region.part === "title") {
      if (!delta) flip();
      return;
    }
    if (region.step) {
      if (delta) return;
      const count = canvas().statusProviders.length;
      const start = canvas().start + region.step;
      update({
        ...studio(),
        target: {
          part: "arrows",
        },
        start:
          studio().overflow === "simulate" && count > 0
            ? (start + count) % count
            : Math.max(0, start),
      });
      return;
    }
    if (delta && status() && region.item) return place(region.item, delta);
    if (delta) {
      const parts = regions().filter((r) => regionId(r) === id);
      const at = parts.findIndex((r) => r.part === target().part);
      const next = parts.slice(at + 1).find((r) => r.part !== target().part);
      const prev = parts
        .slice(0, at)
        .reverse()
        .find((r) => r.part !== target().part);
      inspect((delta > 0 ? (next ?? parts[0]) : (prev ?? parts.at(-1))) ?? region);
    } else {
      const first = context()[0];
      if (first) select(first.id);
    }
  }
  function step(delta) {
    const before = [
      ...tabs(),
      ...toolbar(),
      ...simulations(),
      ...heading(),
      ...panel(),
      ...switches(),
    ];
    const keys = [
      ...new Set([
        ...before.map((a) => a.id),
        ...regions().map(regionId),
        ...controls().map((a) => a.id),
      ]),
    ];
    const index = keys.indexOf(selected());
    const id = keys[index + delta];
    if (!id) return props.scroll()?.scrollBy(delta);
    const region = regions().find((r) => regionId(r) === id);
    if (region && drawer() !== "colors" && drawer() !== "presets") inspect(region);
    else select(id);
  }
  function move(delta) {
    const item = focus()?.item;
    if (item) place(item, delta);
    else if (selected().startsWith("row:")) action(selected(), delta);
  }
  let grid;
  let hidden;
  function hit(event) {
    if (!grid) return;
    const row = canvas().rows[event.y - grid.y];
    return regionAt(row, event.x - grid.x - 2) ?? (!status() ? row?.regions[0] : undefined);
  }
  function inTray(event) {
    return (
      hidden &&
      event.x >= hidden.x &&
      event.x < hidden.x + hidden.width &&
      event.y >= hidden.y &&
      event.y < hidden.y + hidden.height
    );
  }
  function drag(event) {
    if (!ready()) return;
    const current = mode();
    const source =
      current.state === "drag"
        ? current.source
        : selected() === "insert"
          ? {
              kind: "insert",
            }
          : focus()?.item;
    if (!source) return;
    const over = inTray(event) ? -1 : event.y - (grid?.y ?? 0);
    enter({
      state: "drag",
      source,
      over,
    });
    const scroll = props.scroll();
    if (scroll && event.y <= scroll.y) scroll.scrollBy(-1);
    else if (scroll && event.y >= scroll.y + scroll.height - 1) scroll.scrollBy(1);
  }
  function drop(event) {
    const current = mode();
    if (current.state !== "drag") return;
    const source = current.source;
    if (inTray(event)) {
      if (source.kind !== "insert") hide(source);
    } else {
      const region = hit(event);
      // A blank gap is a drop before the next provider, just like its heading.
      const destination =
        region?.part === "title" && source.kind !== "row"
          ? canvas().placement.providers[0]
          : region?.part === "gap" && grid
            ? canvas()
                .rows.slice(event.y - grid.y + 1)
                .find((row) => row.regions[0]?.item?.kind === "provider")?.line.id
            : undefined;
      if (destination)
        place(source, {
          kind: "provider",
          id: destination,
        });
      else if (region?.item) place(source, region.item);
    }
    enter({
      state: "dropped",
    });
  }
  function ready() {
    return mode().state !== "rename" && mode().state !== "confirm";
  }
  function clickAllowed() {
    return ready() && mode().state !== "drag" && mode().state !== "dropped";
  }
  const { Links, Fields } = studioButtons({
    theme,
    selected,
    select,
    mode,
    ready,
    clickAllowed,
    action,
    type,
    double: props.double,
    input: props.input,
    width: () => columns().right,
  });
  function previewColor(segment) {
    const preview = studio().preview;
    if (segment.percent === undefined || (preview !== "Warning" && preview !== "Low"))
      return segmentColor(theme(), settings(), segment);
    // A preview can request a level even if the two thresholds coincide or pace says otherwise.
    const level = preview === "Warning" ? "warning" : "low";
    return segmentColor(
      theme(),
      {
        ...settings(),
        colors: {
          ...settings().colors,
          levelBy: "pace",
        },
      },
      {
        ...segment,
        paceLevel: level,
      },
    );
  }
  function Row(input) {
    const [over, setOver] = createSignal(false);
    const row = () => canvas().rows[input.index];
    const first = () => row().regions[0];
    const active = () => row().regions.some((r) => regionId(r) === selected());
    const handle = () => active() && !!focus()?.item;
    const canHide = () =>
      handle() || (active() && (selected() === "session" || selected() === "runsOut"));
    const atHandle = (event) => grid && event.x === grid.x + canvas().width + 3;
    // Only a press on an already visible × can remove the selection on release.
    let pressedHandle;
    const hovering = () => {
      const state = mode();
      return state.state === "drag" && state.over === input.index;
    };
    const rename = () => {
      const state = mode();
      const region = first();
      return (
        state.state === "rename" &&
        region?.part === "label" &&
        id() &&
        state.input.id === regionId(region)
      );
    };
    const id = () =>
      active() &&
      canvas().rows.findIndex((line) => line.regions.some((r) => regionId(r) === selected())) ===
        input.index;
    return (() => {
      var _el$ = _$createElement("box"),
        _el$2 = _$createElement("text"),
        _el$3 = _$createElement("text");
      _$insertNode(_el$, _el$2);
      _$insertNode(_el$, _el$3);
      _$setProp(_el$, "flexDirection", "row");
      _$setProp(_el$, "height", 1);
      _$setProp(_el$, "flexShrink", 0);
      _$setProp(_el$, "onMouseOver", () => setOver(true));
      _$setProp(_el$, "onMouseOut", () => setOver(false));
      _$setProp(_el$, "onMouseDown", (event) => {
        if (event.button !== 0 || !ready()) return;
        pressedHandle = atHandle(event) && canHide() ? selected() : undefined;
        if (pressedHandle) return;
        const region = hit(event);
        if (!region) return;
        inspect(region);
        if (region.part === "label" && props.double(regionId(region))) type();
      });
      _$setProp(_el$, "onMouseUp", (event) => {
        const pressed = pressedHandle;
        pressedHandle = undefined;
        if (!clickAllowed() || event.button !== 0) return;
        if (atHandle(event)) {
          if (pressed === selected() && canHide()) remove();
          return;
        }
        const region = hit(event);
        if (region && (region.part === "title" || region.step)) action(regionId(region));
      });
      _$setProp(_el$2, "selectable", false);
      _$insert(
        _el$2,
        (() => {
          var _c$ = _$memo(() => !!(handle() || (over() && !status() && first()?.item)));
          return () => (_c$() ? "⠿ " : active() && !overview() ? "› " : "  ");
        })(),
      );
      _$insert(
        _el$,
        _$createComponent(Show, {
          get when() {
            return rename();
          },
          get fallback() {
            return (() => {
              var _el$4 = _$createElement("text");
              _$setProp(_el$4, "wrapMode", "none");
              _$setProp(_el$4, "selectable", false);
              _$insert(_el$4, () =>
                row().line.segments.map((segment) =>
                  (() => {
                    var _el$5 = _$createElement("span");
                    _$insert(_el$5, () => segment.text);
                    _$effect((_$p) =>
                      _$setProp(
                        _el$5,
                        "style",
                        {
                          fg: previewColor(segment),
                          bold: segment.bold === true,
                        },
                        _$p,
                      ),
                    );
                    return _el$5;
                  })(),
                ),
              );
              _$effect((_$p) => _$setProp(_el$4, "width", canvas().width, _$p));
              return _el$4;
            })();
          },
          children: (_editing) =>
            props.input(
              canvas().width,
              lines().find((line) => line.id === row().line.id)?.label ?? "",
            ),
        }),
        _el$3,
      );
      _$setProp(_el$3, "selectable", false);
      _$insert(_el$3, () => (canHide() ? " ×" : "  "));
      _$effect(
        (_p$) => {
          var _v$ = id() ? "quota-settings." + selected() : "quota-canvas-" + input.index,
            _v$2 = hovering()
              ? theme().background.action.primary.focused
              : over() || (active() && !!focus()?.item)
                ? theme().background.raised.high
                : undefined,
            _v$3 = accent(),
            _v$4 = accent();
          _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "id", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = _$setProp(_el$, "backgroundColor", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = _$setProp(_el$2, "fg", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = _$setProp(_el$3, "fg", _v$4, _p$.o));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined,
        },
      );
      return _el$;
    })();
  }
  const title = () => {
    if (drawer() === "colors") return "全部颜色";
    if (drawer() === "presets") return "预设";
    if (overview()) return TITLES[mainSurface()];
    if (target().item?.kind === "divider") return "分隔线";
    const part = target().part;
    const name = part in PARTS ? PARTS[part] : part[0].toUpperCase() + part.slice(1);
    return name;
  };
  const muted = () => theme().text.muted;
  const rule = (width) =>
    (() => {
      var _el$6 = _$createElement("text");
      _$setProp(_el$6, "wrapMode", "none");
      _$setProp(_el$6, "selectable", false);
      _$insert(_el$6, () => "─".repeat(Math.max(0, width)));
      _$effect((_$p) => _$setProp(_el$6, "fg", theme().border.base, _$p));
      return _el$6;
    })();
  // A native box title disappears entirely near the frame width. Draw just the top edge here.
  function Legend() {
    const name = () => (surface() === "collapsed" ? "折叠侧栏" : TITLES[surface()]);
    const label = () => {
      const width = columns().left - 5;
      const hint = ["点击编辑 · 拖动排序", "点击 · 拖动排序", "点击 · 拖动移动", "点击编辑"].find(
        (text) => columnsOf(name() + " · " + text) <= width,
      );
      return hint ? name() + " · " + hint : fit(name(), width).trimEnd();
    };
    return (() => {
      var _el$7 = _$createElement("text"),
        _el$8 = _$createTextNode(`╭─ `),
        _el$9 = _$createElement("span");
      _$insertNode(_el$7, _el$8);
      _$insertNode(_el$7, _el$9);
      _$setProp(_el$7, "wrapMode", "none");
      _$setProp(_el$7, "selectable", false);
      _$insert(_el$9, () => label().slice(0, name().length));
      _$insert(
        _el$7,
        () =>
          label().slice(name().length) +
          " " +
          "─".repeat(Math.max(0, columns().left - columnsOf(label()) - 5)) +
          "╮",
        null,
      );
      _$effect(
        (_p$) => {
          var _v$5 = muted(),
            _v$6 = {
              fg: theme().text.base,
              bold: true,
            };
          _v$5 !== _p$.e && (_p$.e = _$setProp(_el$7, "fg", _v$5, _p$.e));
          _v$6 !== _p$.t && (_p$.t = _$setProp(_el$9, "style", _v$6, _p$.t));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
        },
      );
      return _el$7;
    })();
  }
  const draggingToTray = () => {
    const current = mode();
    return current.state === "drag" && current.over === -1;
  };
  function Preview() {
    return (() => {
      var _el$0 = _$createElement("box"),
        _el$1 = _$createElement("box"),
        _el$10 = _$createElement("box"),
        _el$12 = _$createElement("box"),
        _el$13 = _$createElement("text"),
        _el$15 = _$createElement("box"),
        _el$16 = _$createElement("box"),
        _el$17 = _$createElement("text");
      _$insertNode(_el$0, _el$1);
      _$insertNode(_el$0, _el$12);
      _$insertNode(_el$0, _el$15);
      _$setProp(_el$0, "flexShrink", 0);
      _$insert(_el$0, _$createComponent(Legend, {}), _el$1);
      _$insertNode(_el$1, _el$10);
      _$setProp(_el$1, "id", "quota-studio-preview");
      _$setProp(_el$1, "border", ["left", "right", "bottom"]);
      _$setProp(_el$1, "borderStyle", "rounded");
      _$setProp(_el$1, "paddingBottom", 1);
      _$setProp(_el$1, "alignItems", "center");
      _$setProp(_el$1, "flexShrink", 0);
      _$use((element) => {
        grid = element;
      }, _el$10);
      _$setProp(_el$10, "marginTop", 1);
      _$setProp(_el$10, "flexShrink", 0);
      _$insert(
        _el$10,
        _$createComponent(For, {
          get each() {
            return canvas().rows.map((_, index) => index);
          },
          children: (index) =>
            _$createComponent(Row, {
              index: index,
            }),
        }),
      );
      _$insert(
        _el$1,
        _$createComponent(Show, {
          get when() {
            return !props.snapshot() || !canvas().placement.providers.length;
          },
          get children() {
            var _el$11 = _$createElement("text");
            _$insert(_el$11, () => (props.snapshot() ? "没有可见服务商" : "配额加载中…"));
            _$effect((_$p) => _$setProp(_el$11, "fg", muted(), _$p));
            return _el$11;
          },
        }),
        null,
      );
      _$insertNode(_el$12, _el$13);
      _$setProp(_el$12, "flexDirection", "row");
      _$setProp(_el$12, "flexWrap", "wrap");
      _$setProp(_el$12, "marginTop", 1);
      _$setProp(_el$12, "columnGap", 1);
      _$insertNode(_el$13, _$createTextNode(`模拟：`));
      _$insert(
        _el$12,
        _$createComponent(Links, {
          get actions() {
            return simulations();
          },
          separator: "\xB7",
        }),
        null,
      );
      _$insertNode(_el$15, _el$16);
      _$use((element) => {
        hidden = element;
      }, _el$15);
      _$setProp(_el$15, "marginTop", 1);
      _$setProp(_el$15, "flexShrink", 0);
      _$insert(_el$15, () => rule(columns().left), _el$16);
      _$insertNode(_el$16, _el$17);
      _$setProp(_el$16, "flexDirection", "row");
      _$setProp(_el$16, "flexWrap", "wrap");
      _$setProp(_el$16, "columnGap", 2);
      _$setProp(_el$16, "marginTop", 1);
      _$insert(
        _el$16,
        _$createComponent(Links, {
          get actions() {
            return tray().filter((button) => button.id === "insert");
          },
        }),
        _el$17,
      );
      _$insert(_el$17, () => (draggingToTray() ? "隐藏区：松开以隐藏" : "隐藏区："));
      _$insert(
        _el$16,
        _$createComponent(Links, {
          get actions() {
            return tray().filter((button) => button.id !== "insert");
          },
        }),
        null,
      );
      _$insert(
        _el$16,
        _$createComponent(Show, {
          get when() {
            return !tray().some((button) => button.id !== "insert");
          },
          get children() {
            var _el$18 = _$createElement("text");
            _$insertNode(_el$18, _$createTextNode(`拖到这里`));
            _$effect((_$p) => _$setProp(_el$18, "fg", muted(), _$p));
            return _el$18;
          },
        }),
        null,
      );
      _$insert(
        _el$15,
        _$createComponent(Show, {
          get when() {
            return offline().length;
          },
          get children() {
            var _el$20 = _$createElement("box"),
              _el$21 = _$createElement("text"),
              _el$22 = _$createElement("text");
            _$insertNode(_el$20, _el$21);
            _$insertNode(_el$20, _el$22);
            _$setProp(_el$20, "marginTop", 1);
            _$setProp(_el$21, "wrapMode", "word");
            _$insert(_el$21, () => "离线期间保存过：" + offline().join("、"));
            _$insertNode(_el$22, _$createTextNode(`（恢复后保留原位）`));
            _$effect(
              (_p$) => {
                var _v$7 = muted(),
                  _v$8 = muted();
                _v$7 !== _p$.e && (_p$.e = _$setProp(_el$21, "fg", _v$7, _p$.e));
                _v$8 !== _p$.t && (_p$.t = _$setProp(_el$22, "fg", _v$8, _p$.t));
                return _p$;
              },
              {
                e: undefined,
                t: undefined,
              },
            );
            return _el$20;
          },
        }),
        null,
      );
      _$effect(
        (_p$) => {
          var _v$9 = columns().left,
            _v$0 = muted(),
            _v$1 = columns().left,
            _v$10 = canvas().width + 4,
            _v$11 = muted(),
            _v$12 = draggingToTray() ? accent() : muted();
          _v$9 !== _p$.e && (_p$.e = _$setProp(_el$0, "width", _v$9, _p$.e));
          _v$0 !== _p$.t && (_p$.t = _$setProp(_el$1, "borderColor", _v$0, _p$.t));
          _v$1 !== _p$.a && (_p$.a = _$setProp(_el$1, "width", _v$1, _p$.a));
          _v$10 !== _p$.o && (_p$.o = _$setProp(_el$10, "width", _v$10, _p$.o));
          _v$11 !== _p$.i && (_p$.i = _$setProp(_el$13, "fg", _v$11, _p$.i));
          _v$12 !== _p$.n && (_p$.n = _$setProp(_el$17, "fg", _v$12, _p$.n));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
          o: undefined,
          i: undefined,
          n: undefined,
        },
      );
      return _el$0;
    })();
  }
  function Guide() {
    return (() => {
      var _el$24 = _$createElement("box"),
        _el$25 = _$createElement("text"),
        _el$26 = _$createElement("b"),
        _el$28 = _$createElement("box"),
        _el$32 = _$createElement("box"),
        _el$33 = _$createElement("box"),
        _el$34 = _$createElement("text"),
        _el$35 = _$createElement("b");
      _$insertNode(_el$24, _el$25);
      _$insertNode(_el$24, _el$28);
      _$insertNode(_el$24, _el$32);
      _$insertNode(_el$24, _el$33);
      _$setProp(_el$24, "flexShrink", 0);
      _$setProp(_el$24, "marginTop", 1);
      _$insertNode(_el$25, _el$26);
      _$insertNode(_el$26, _$createTextNode(`快速指南`));
      _$setProp(_el$28, "marginTop", 1);
      _$setProp(_el$28, "rowGap", 1);
      _$setProp(_el$28, "flexShrink", 0);
      _$insert(
        _el$28,
        _$createComponent(For, {
          get each() {
            return GUIDES[surface()];
          },
          children: (hint) =>
            (() => {
              var _el$36 = _$createElement("box"),
                _el$37 = _$createElement("text"),
                _el$39 = _$createElement("text");
              _$insertNode(_el$36, _el$37);
              _$insertNode(_el$36, _el$39);
              _$setProp(_el$36, "flexDirection", "row");
              _$insertNode(_el$37, _$createTextNode(`• `));
              _$setProp(_el$39, "flexShrink", 1);
              _$setProp(_el$39, "wrapMode", "word");
              _$insert(_el$39, hint);
              _$effect(
                (_p$) => {
                  var _v$15 = accent(),
                    _v$16 = muted();
                  _v$15 !== _p$.e && (_p$.e = _$setProp(_el$37, "fg", _v$15, _p$.e));
                  _v$16 !== _p$.t && (_p$.t = _$setProp(_el$39, "fg", _v$16, _p$.t));
                  return _p$;
                },
                {
                  e: undefined,
                  t: undefined,
                },
              );
              return _el$36;
            })(),
        }),
        null,
      );
      _$insert(
        _el$28,
        _$createComponent(Show, {
          get when() {
            return panel().length;
          },
          get children() {
            var _el$29 = _$createElement("box"),
              _el$30 = _$createElement("text");
            _$insertNode(_el$29, _el$30);
            _$setProp(_el$29, "flexDirection", "row");
            _$insertNode(_el$30, _$createTextNode(`• `));
            _$insert(
              _el$29,
              _$createComponent(Links, {
                get actions() {
                  return panel();
                },
              }),
              null,
            );
            _$effect((_$p) => _$setProp(_el$30, "fg", accent(), _$p));
            return _el$29;
          },
        }),
        null,
      );
      _$setProp(_el$32, "marginTop", 1);
      _$insert(_el$32, () => rule(columns().right));
      _$insertNode(_el$33, _el$34);
      _$setProp(_el$33, "marginTop", 1);
      _$insertNode(_el$34, _el$35);
      _$insert(_el$35, () => TITLES[surface()] + "选项");
      _$effect(
        (_p$) => {
          var _v$13 = theme().text.base,
            _v$14 = theme().text.base;
          _v$13 !== _p$.e && (_p$.e = _$setProp(_el$25, "fg", _v$13, _p$.e));
          _v$14 !== _p$.t && (_p$.t = _$setProp(_el$34, "fg", _v$14, _p$.t));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
        },
      );
      return _el$24;
    })();
  }
  function Inspector() {
    const colors = () => drawer() === "colors";
    const local = createMemo(() =>
      context().filter(
        (field) =>
          field.id.startsWith(surface() + ".") ||
          field.id.startsWith("row:") ||
          ["hide", "window", "rename"].includes(field.id),
      ),
    );
    const shared = () => context().filter((field) => !local().includes(field));
    return (() => {
      var _el$40 = _$createElement("box"),
        _el$41 = _$createElement("box"),
        _el$42 = _$createElement("text"),
        _el$43 = _$createElement("b");
      _$insertNode(_el$40, _el$41);
      _$setProp(_el$40, "flexShrink", 0);
      _$insertNode(_el$41, _el$42);
      _$setProp(_el$41, "flexDirection", "row");
      _$setProp(_el$41, "columnGap", 3);
      _$setProp(_el$41, "flexWrap", "wrap");
      _$insertNode(_el$42, _el$43);
      _$insert(_el$43, title);
      _$insert(
        _el$41,
        _$createComponent(Links, {
          get actions() {
            return heading();
          },
        }),
        null,
      );
      _$insert(_el$40, () => rule(columns().right), null);
      _$insert(
        _el$40,
        _$createComponent(Show, {
          get when() {
            return overview();
          },
          get fallback() {
            return (() => {
              var _el$45 = _$createElement("box"),
                _el$46 = _$createElement("text");
              _$insertNode(_el$45, _el$46);
              _$setProp(_el$45, "flexShrink", 0);
              _$insertNode(_el$46, _$createTextNode(`应用于所有位置`));
              _$insert(
                _el$45,
                _$createComponent(Show, {
                  get when() {
                    return colors();
                  },
                  get fallback() {
                    return (() => {
                      var _el$51 = _$createElement("box");
                      _$setProp(_el$51, "marginTop", 1);
                      _$setProp(_el$51, "flexShrink", 0);
                      _$insert(
                        _el$51,
                        _$createComponent(Fields, {
                          get actions() {
                            return shared();
                          },
                        }),
                        null,
                      );
                      _$insert(
                        _el$51,
                        _$createComponent(Show, {
                          get when() {
                            return target().part === "bar";
                          },
                          get children() {
                            var _el$52 = _$createElement("box"),
                              _el$53 = _$createElement("text");
                            _$insertNode(_el$52, _el$53);
                            _$setProp(_el$52, "marginTop", 1);
                            _$insertNode(
                              _el$53,
                              _$createTextNode(
                                `圆角进度条需要 Nerd Font 或 Powerline 字体。┃ 标记均匀使用位置。`,
                              ),
                            );
                            _$setProp(_el$53, "wrapMode", "word");
                            _$effect((_$p) => _$setProp(_el$53, "fg", muted(), _$p));
                            return _el$52;
                          },
                        }),
                        null,
                      );
                      _$insert(
                        _el$51,
                        _$createComponent(Show, {
                          get when() {
                            return local().length;
                          },
                          get children() {
                            var _el$55 = _$createElement("box"),
                              _el$56 = _$createElement("text"),
                              _el$57 = _$createTextNode(`仅`),
                              _el$58 = _$createElement("box");
                            _$insertNode(_el$55, _el$56);
                            _$insertNode(_el$55, _el$58);
                            _$setProp(_el$55, "marginTop", 1);
                            _$insert(_el$55, () => rule(columns().right), _el$56);
                            _$insertNode(_el$56, _el$57);
                            _$insert(_el$56, () => TITLES[surface()], null);
                            _$setProp(_el$58, "marginTop", 1);
                            _$insert(
                              _el$58,
                              _$createComponent(Fields, {
                                get actions() {
                                  return local();
                                },
                              }),
                            );
                            _$effect((_$p) => _$setProp(_el$56, "fg", muted(), _$p));
                            return _el$55;
                          },
                        }),
                        null,
                      );
                      return _el$51;
                    })();
                  },
                  get children() {
                    var _el$48 = _$createElement("box"),
                      _el$49 = _$createElement("box"),
                      _el$50 = _$createElement("box");
                    _$insertNode(_el$48, _el$49);
                    _$insertNode(_el$48, _el$50);
                    _$setProp(_el$48, "marginTop", 1);
                    _$setProp(_el$48, "flexShrink", 0);
                    _$insert(
                      _el$48,
                      _$createComponent(Fields, {
                        get actions() {
                          return context().slice(0, 4);
                        },
                      }),
                      _el$49,
                    );
                    _$setProp(_el$49, "marginTop", 1);
                    _$insert(_el$49, () => rule(columns().right));
                    _$setProp(_el$50, "marginTop", 1);
                    _$insert(
                      _el$50,
                      _$createComponent(Fields, {
                        get actions() {
                          return context().slice(4);
                        },
                        compact: true,
                      }),
                    );
                    return _el$48;
                  },
                }),
                null,
              );
              _$effect((_$p) => _$setProp(_el$46, "fg", muted(), _$p));
              return _el$45;
            })();
          },
          get children() {
            return [
              _$createComponent(Guide, {}),
              (() => {
                var _el$44 = _$createElement("box");
                _$setProp(_el$44, "marginTop", 1);
                _$setProp(_el$44, "flexShrink", 0);
                _$insert(
                  _el$44,
                  _$createComponent(Fields, {
                    get actions() {
                      return overviewFields();
                    },
                  }),
                );
                return _el$44;
              })(),
            ];
          },
        }),
        null,
      );
      _$effect(
        (_p$) => {
          var _v$17 = columns().right,
            _v$18 = overview() ? "space-between" : "flex-start",
            _v$19 = theme().text.base;
          _v$17 !== _p$.e && (_p$.e = _$setProp(_el$40, "width", _v$17, _p$.e));
          _v$18 !== _p$.t && (_p$.t = _$setProp(_el$41, "justifyContent", _v$18, _p$.t));
          _v$19 !== _p$.a && (_p$.a = _$setProp(_el$42, "fg", _v$19, _p$.a));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
        },
      );
      return _el$40;
    })();
  }
  function View() {
    return (() => {
      var _el$59 = _$createElement("box"),
        _el$60 = _$createElement("box"),
        _el$61 = _$createElement("box"),
        _el$62 = _$createElement("box"),
        _el$63 = _$createElement("box");
      _$insertNode(_el$59, _el$60);
      _$insertNode(_el$59, _el$63);
      _$setProp(_el$59, "flexDirection", "column");
      _$setProp(_el$59, "flexShrink", 0);
      _$setProp(_el$59, "onMouseDrag", drag);
      _$setProp(_el$59, "onMouseDragEnd", drop);
      _$insertNode(_el$60, _el$61);
      _$insertNode(_el$60, _el$62);
      _$setProp(_el$60, "flexDirection", "row");
      _$setProp(_el$60, "justifyContent", "space-between");
      _$setProp(_el$60, "flexWrap", "wrap");
      _$setProp(_el$60, "columnGap", 2);
      _$setProp(_el$61, "flexDirection", "row");
      _$setProp(_el$61, "columnGap", 1);
      _$setProp(_el$61, "flexWrap", "wrap");
      _$insert(
        _el$61,
        _$createComponent(Links, {
          get actions() {
            return tabs();
          },
          separator: "\xB7",
        }),
      );
      _$setProp(_el$62, "flexDirection", "row");
      _$setProp(_el$62, "columnGap", 2);
      _$setProp(_el$62, "flexWrap", "wrap");
      _$insert(
        _el$62,
        _$createComponent(Links, {
          get actions() {
            return toolbar();
          },
          separator: "\xB7",
        }),
        null,
      );
      _$insert(_el$62, () => props.commands(), null);
      _$insert(_el$59, () => rule(props.width()), _el$63);
      _$setProp(_el$63, "id", "quota-studio-columns");
      _$setProp(_el$63, "flexShrink", 0);
      _$setProp(_el$63, "rowGap", 1);
      _$setProp(_el$63, "marginTop", 1);
      _$insert(_el$63, _$createComponent(Preview, {}), null);
      _$insert(
        _el$63,
        _$createComponent(Show, {
          get when() {
            return columns().split;
          },
          get fallback() {
            return rule(props.width());
          },
          get children() {
            var _el$64 = _$createElement("box");
            _$setProp(_el$64, "width", 1);
            _$setProp(_el$64, "flexShrink", 0);
            _$setProp(_el$64, "border", ["left"]);
            _$effect((_$p) => _$setProp(_el$64, "borderColor", theme().border.base, _$p));
            return _el$64;
          },
        }),
        null,
      );
      _$insert(_el$63, _$createComponent(Inspector, {}), null);
      _$effect(
        (_p$) => {
          var _v$20 = props.width(),
            _v$21 = columns().split ? "row" : "column",
            _v$22 = columns().gap;
          _v$20 !== _p$.e && (_p$.e = _$setProp(_el$59, "width", _v$20, _p$.e));
          _v$21 !== _p$.t && (_p$.t = _$setProp(_el$63, "flexDirection", _v$21, _p$.t));
          _v$22 !== _p$.a && (_p$.a = _$setProp(_el$63, "columnGap", _v$22, _p$.a));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
        },
      );
      return _el$59;
    })();
  }
  return {
    View,
    step,
    move,
    remove,
    type,
    activate: () => action(selected()),
    sideways: (delta) => action(selected(), delta),
  };
}
