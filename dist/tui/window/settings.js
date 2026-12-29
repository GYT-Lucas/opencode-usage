/** @jsxImportSource @opentui/solid */
/**
 * The Settings tabs edit settings.jsonc; surfaces preview saved settings with draft changes.
 * Customize opens the live studio. The keyboard index has a list left of the body (`Pages`), like Usage's ranges. When a page shows,
 * the list has the keyboard: ↑↓ change the page, → or enter go to the page's first line, and ↑
 * on that line goes back to the list.
 */
import { RGBA, TextAttributes } from "@opentui/core";
import { use as _$use } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import { pluginSearchItem, searchSettings } from "../../settings/search.js";
import { columnsOf } from "../../view/columns.js";
import { DEFAULT_WORDS, fit } from "../../view/format.js";
import { barSegments } from "../../view/text.js";
import { rpcErrorMessage } from "../client.js";
import { isSurfaceTab } from "../display.js";
import { KEY_LAYERS } from "../key-layers.js";
import { segmentColor } from "../theme.js";
import { stepSelection } from "./option-line.js";
import { Rail, railRoom } from "./rail.js";
import {
  lineKey,
  pageSearchItems,
  resetPage,
  SWITCH_ID,
  settingsPage,
  windowTitle,
} from "./settings-page.js";
import { resume, searchStudio, studioFor } from "./studio-model.js";
import { createStudio } from "./studio.js";
import { showsRows, surfaceEditor } from "./surface-editor.js";
export const SETTINGS_TABS = [
  {
    tab: "layout",
    title: "所有位置",
    watchesSidebar: true,
  },
  {
    tab: "sidebar",
    title: "侧栏",
    switchTitle: "在会话侧栏显示配额面板",
    watchesSidebar: true,
  },
  {
    tab: "collapsed",
    title: "折叠栏",
    switchTitle: "面板折叠时每个服务商显示一行",
    watchesSidebar: true,
  },
  {
    tab: "statusLine",
    title: "状态行",
    switchTitle: "显示配额状态行",
    watchesSidebar: false,
  },
  {
    tab: "toast",
    title: "通知",
    switchTitle: "显示配额通知",
    watchesSidebar: false,
  },
  {
    tab: "colors",
    title: "颜色",
    watchesSidebar: true,
  },
  {
    tab: "providers",
    title: "服务商",
    watchesSidebar: true,
  },
];
/**
 * The Settings tabs of the window's tab bar, each with its pages: Layout has All places, then one
 * per place; the others are one page each.
 */
export const SETTINGS_GROUPS = [
  {
    title: "自定义",
    pages: ["studio"],
  },
  {
    title: "布局",
    pages: ["layout", "sidebar", "collapsed", "statusLine", "toast"],
  },
  {
    title: "颜色",
    pages: ["colors"],
  },
  {
    title: "服务商",
    pages: ["providers"],
  },
];
export function isSettingsTab(tab) {
  return tab === "studio" || SETTINGS_TABS.some((item) => item.tab === tab);
}
/** The pages of `tab`'s Settings tab when it has more than one, for the list left of the body. */
function pagesOf(tab) {
  const pages = SETTINGS_GROUPS.find((group) => group.pages.includes(tab))?.pages ?? [];
  return pages.length > 1 ? pages : undefined;
}
function pageTitle(tab) {
  return SETTINGS_TABS.find((item) => item.tab === tab)?.title ?? tab;
}
/** What the window keeps left of a Settings tab's body: Layout's page list, else nothing. */
export function pagesRoom(tab) {
  const pages = isSettingsTab(tab) ? pagesOf(tab) : undefined;
  return pages ? railRoom(PAGE_LIST_GAP) : 0;
}
/** "Reset page" on Layout's pages, which reset only their own lines; "Reset tab" elsewhere. */
function resetLabel(tab) {
  return pagesOf(tab) ? "重置本页" : "重置本页签";
}
const KEYS = "配额窗口";
const TRANSPARENT = RGBA.fromInts(0, 0, 0, 0);
/** The selection id of Layout's page list: the list has the keyboard. */
const PAGES_ID = "pages";
/** The body starts right after the page list's line: its lines carry their own indent. */
const PAGE_LIST_GAP = 0;
const DOUBLE_CLICK_MS = 400;
/** A line's columns besides its title and value: the 3 spaces, the title's space, "‹ " and " ›". */
const LINE_FRAME = 8;
const TITLE_WIDTH = 26;
const TITLE_MIN = 12;
const VALUE_WIDTH = 24;
const VALUE_MIN = 6;
/**
 * A line's title and value widths in `width` columns: 26 and the value's own width when both
 * fit; else the title gives way first (down to 12 columns), then the value (down to 6).
 */
export function lineColumns(width, valueWidth = VALUE_WIDTH) {
  if (width === undefined)
    return {
      title: TITLE_WIDTH,
      value: valueWidth,
    };
  const room = width - LINE_FRAME;
  const title = Math.max(TITLE_MIN, Math.min(TITLE_WIDTH, room - valueWidth));
  const value = Math.max(Math.min(VALUE_MIN, valueWidth), Math.min(valueWidth, room - title));
  return {
    title,
    value,
  };
}
/** Renderable id of a line, so the list can scroll it into view. */
function boxId(id) {
  return `quota-settings.${id}`;
}
/** A tab jump mounts a fresh scrollbox. Resolve the row after layout, once the refreshed
 * settings have supplied the current rows. Older OpenTUI versions only have the direct call. */
export function scrollToSetting(scroll, id) {
  if (!scroll || scroll.isDestroyed) return;
  const reveal = () => scroll.scrollChildIntoView(boxId(id));
  if (typeof scroll.afterLayout === "function") scroll.afterLayout(reveal);
  else reveal();
}
/** Renderable id of a page in Layout's page list. */
function pageId(tab) {
  return `quota-layout-page-${tab}`;
}
/**
 * One-line text that keeps its width, unless `shrink` lets it give way. With `wrap` (notes,
 * details) it goes on to more lines between words instead of being cut.
 */
export function Cell(props) {
  return (() => {
    var _el$ = _$createElement("text");
    _$setProp(_el$, "selectable", false);
    _$insert(_el$, () => props.children);
    _$effect(
      (_p$) => {
        var _v$ = props.fg,
          _v$2 = props.bold ? TextAttributes.BOLD : TextAttributes.NONE,
          _v$3 = props.wrap ? "word" : "none",
          _v$4 = props.shrink ? 1 : 0,
          _v$5 = props.onUp;
        _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "fg", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = _$setProp(_el$, "attributes", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = _$setProp(_el$, "wrapMode", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = _$setProp(_el$, "flexShrink", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = _$setProp(_el$, "onMouseUp", _v$5, _p$.i));
        return _p$;
      },
      {
        e: undefined,
        t: undefined,
        a: undefined,
        o: undefined,
        i: undefined,
      },
    );
    return _el$;
  })();
}
/** A window tab's option line: title, ‹ value ›, value ▸ or a tick, color swatches, then a note. */
export function OptionRow(props) {
  const line = props.line;
  const fg = () => (props.active ? props.theme.text.action.primary.focused : props.theme.text.base);
  const arrow = () => (props.active ? fg() : props.theme.text.action.primary.selected);
  const note = () => line.note?.() ?? "";
  const columns = () => lineColumns(props.width, props.valueWidth);
  function value() {
    const width = columns().value;
    const display = props.barPreview;
    if (!display || display.layout.bar === "none") return fit(line.value(), width);
    const cells = 5;
    const sample = barSegments(display.layout.bar, 60, cells, undefined, DEFAULT_WORDS);
    return [
      ...sample.map((part) =>
        (() => {
          var _el$2 = _$createElement("span");
          _$insert(_el$2, () => part.text);
          _$effect((_$p) =>
            _$setProp(
              _el$2,
              "style",
              {
                fg: segmentColor(props.theme, display, part),
              },
              _$p,
            ),
          );
          return _el$2;
        })(),
      ),
      fit(` ${line.value()}`, width - cells),
    ];
  }
  /** Where the value starts: past the 3 spaces, the title, its space and the "‹ ". */
  const valueColumn = () => 3 + columns().title + 1 + 2;
  const noteInline = () => {
    if (props.width === undefined) return true;
    const swatches = 3 * (line.swatches?.() ?? []).length;
    const end = valueColumn() + columns().value + 2 + swatches;
    return end + 3 + columnsOf(note()) <= props.width;
  };
  const indent = "  ".repeat(line.depth ?? 0);
  // A tick without a word has the value's room too, so a long name shows whole.
  const titleWidth = () =>
    line.tick && !line.value() ? columns().title + 2 + columns().value : columns().title;
  /** On the selected line's highlight, the highlight's text color; under it, its own color. */
  const noteColor = (onHighlight) =>
    props.active && onHighlight
      ? fg()
      : line.warning
        ? props.theme.text.feedback.warning.base
        : props.theme.text.muted;
  return [
    _$createComponent(Show, {
      get when() {
        return line.group;
      },
      get children() {
        var _el$3 = _$createElement("box");
        _$insert(
          _el$3,
          _$createComponent(Cell, {
            get fg() {
              return props.theme.text.action.primary.selected;
            },
            bold: true,
            get children() {
              return ` ${line.group}`;
            },
          }),
        );
        _$effect((_$p) => _$setProp(_el$3, "paddingTop", props.first ? 0 : 1, _$p));
        return _el$3;
      },
    }),
    _$createComponent(Show, {
      get when() {
        return line.gap;
      },
      get children() {
        var _el$4 = _$createElement("box");
        _$setProp(_el$4, "height", 1);
        return _el$4;
      },
    }),
    (() => {
      var _el$5 = _$createElement("box");
      _$setProp(_el$5, "flexDirection", "row");
      _$insert(
        _el$5,
        _$createComponent(Cell, {
          get fg() {
            return fg();
          },
          get onUp() {
            return _$memo(() => !!line.tick)() ? props.click(props.use) : undefined;
          },
          get children() {
            return `   ${indent}${fit(line.title, titleWidth() - indent.length)} `;
          },
        }),
        null,
      );
      _$insert(
        _el$5,
        _$createComponent(Cell, {
          get fg() {
            return arrow();
          },
          get onUp() {
            return props.click(() => line.cycle?.(-1));
          },
          get children() {
            return line.cycle && !line.tick ? "‹ " : "  ";
          },
        }),
        null,
      );
      _$insert(
        _el$5,
        _$createComponent(Show, {
          get when() {
            return props.input;
          },
          get fallback() {
            return _$createComponent(Cell, {
              get fg() {
                return _$memo(() => !!line.tick)() ? noteColor(true) : fg();
              },
              get onUp() {
                return props.click(props.use);
              },
              get children() {
                return value();
              },
            });
          },
          get children() {
            return props.input?.(columns().value);
          },
        }),
        null,
      );
      _$insert(
        _el$5,
        _$createComponent(Cell, {
          get fg() {
            return arrow();
          },
          get onUp() {
            return props.click(props.use);
          },
          get children() {
            return _$memo(() => !!line.run)() ? " ▸" : line.cycle && !line.tick ? " ›" : "  ";
          },
        }),
        null,
      );
      _$insert(
        _el$5,
        _$createComponent(Show, {
          get when() {
            return line.swatches;
          },
          get children() {
            return _$createComponent(Cell, {
              get children() {
                return (line.swatches?.() ?? []).map((color) =>
                  (() => {
                    var _el$9 = _$createElement("span");
                    _$insertNode(_el$9, _$createTextNode(` ██`));
                    _$setProp(_el$9, "style", {
                      fg: color,
                    });
                    return _el$9;
                  })(),
                );
              },
            });
          },
        }),
        null,
      );
      _$insert(
        _el$5,
        _$createComponent(Show, {
          get when() {
            return _$memo(() => !!note())() && noteInline();
          },
          get children() {
            var _el$6 = _$createElement("box");
            _$setProp(_el$6, "paddingLeft", 3);
            _$setProp(_el$6, "flexShrink", 1);
            _$insert(
              _el$6,
              _$createComponent(Cell, {
                get fg() {
                  return noteColor(true);
                },
                shrink: true,
                wrap: true,
                get children() {
                  return note();
                },
              }),
            );
            return _el$6;
          },
        }),
        null,
      );
      _$effect(
        (_p$) => {
          var _v$6 = boxId(line.id),
            _v$7 = props.active ? props.theme.background.action.primary.focused : TRANSPARENT,
            _v$8 = props.press;
          _v$6 !== _p$.e && (_p$.e = _$setProp(_el$5, "id", _v$6, _p$.e));
          _v$7 !== _p$.t && (_p$.t = _$setProp(_el$5, "backgroundColor", _v$7, _p$.t));
          _v$8 !== _p$.a && (_p$.a = _$setProp(_el$5, "onMouseDown", _v$8, _p$.a));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
        },
      );
      return _el$5;
    })(),
    _$createComponent(Show, {
      get when() {
        return _$memo(() => !!note())() && !noteInline();
      },
      get children() {
        var _el$7 = _$createElement("box");
        _$insert(
          _el$7,
          _$createComponent(Cell, {
            get fg() {
              return noteColor(false);
            },
            shrink: true,
            wrap: true,
            get children() {
              return note();
            },
          }),
        );
        _$effect(
          (_p$) => {
            var _v$9 = valueColumn(),
              _v$0 = props.width;
            _v$9 !== _p$.e && (_p$.e = _$setProp(_el$7, "paddingLeft", _v$9, _p$.e));
            _v$0 !== _p$.t && (_p$.t = _$setProp(_el$7, "width", _v$0, _p$.t));
            return _p$;
          },
          {
            e: undefined,
            t: undefined,
          },
        );
        return _el$7;
      },
    }),
    _$createComponent(Show, {
      get when() {
        return line.detail;
      },
      get children() {
        var _el$8 = _$createElement("box");
        _$insert(
          _el$8,
          _$createComponent(Cell, {
            get fg() {
              return props.theme.text.muted;
            },
            shrink: true,
            wrap: true,
            get children() {
              return line.detail;
            },
          }),
        );
        _$effect(
          (_p$) => {
            var _v$1 = valueColumn(),
              _v$10 = props.width;
            _v$1 !== _p$.e && (_p$.e = _$setProp(_el$8, "paddingLeft", _v$1, _p$.e));
            _v$10 !== _p$.t && (_p$.t = _$setProp(_el$8, "width", _v$10, _p$.t));
            return _p$;
          },
          {
            e: undefined,
            t: undefined,
          },
        );
        return _el$8;
      },
    }),
  ];
}
export function createSettingsEditor(api, display, toasts) {
  const [tab, setTabNow] = createSignal();
  const [selected, setSelected] = createSignal("");
  const [mode, enter] = createSignal({
    state: "browse",
  });
  const [studio, updateStudio] = createSignal(studioFor());
  const [measured, setMeasured] = createSignal({
    sidebar: 36,
    statusLine: 0,
    above: 0,
  });
  const currentSurface = () => (tab() === "studio" ? studio().surface : tab());
  const typing = () => {
    const current = mode();
    return current.state === "rename" ? current.input : undefined;
  };
  const setTyping = (input) => {
    const current = mode();
    const back = current.state === "rename" ? current.back : current;
    enter(
      input
        ? {
            state: "rename",
            input,
            back,
          }
        : back,
    );
  };
  const search = () => {
    const current = mode();
    return current.state === "search" ? current : undefined;
  };
  const setSearch = (input) => {
    const current = mode();
    const back = current.state === "search" ? current.back : current;
    enter(
      input
        ? {
            state: "search",
            ...input,
            back,
          }
        : back,
    );
  };
  const confirming = () => mode().state === "confirm";
  const setConfirming = (ask) => {
    if (ask && !confirming())
      enter({
        state: "confirm",
        back: mode(),
      });
    if (!ask && confirming()) enter(resume(mode()));
  };
  const [revealed, setRevealed] = createSignal();
  let searchInput;
  const [sidebars, setSidebars] = createSignal(0);
  const [sidebar, setSidebar] = createSignal({
    state: "idle",
  });
  function toggleSidebar() {
    try {
      api.keymap.dispatch("session.sidebar.toggle");
      return true;
    } catch {
      // Hosts without this command can still show the editing note in the sidebar.
      return false;
    }
  }
  function restoreSidebar() {
    const restore = sidebar().state === "hidden-by-settings" && sidebars() === 0;
    setSidebar({
      state: "idle",
    });
    if (restore) toggleSidebar();
  }
  let lastPress = {
    id: "",
    atMs: 0,
  };
  /** Windows showing the Toast page: OpenCode can draw the window again before the old one goes. */
  let toastPages = 0;
  /** The inline input while a line takes typing; its keys work only while it has the keyboard. */
  let typingInput;
  const theme = () => api.theme;
  const shown = () => display.shown();
  const server = display.server;
  const settingsMenu = () =>
    server.value("system.settingsMenu") === "classic" ? "classic" : "new";
  const dirty = server.dirty;
  const discard = server.discard;
  /** `tab`'s page over this window's draft. */
  function pageOf(settingsTab, snapshot, refocus, reveal = revealed()) {
    return settingsPage({
      tab: settingsTab,
      draft: display,
      snapshot,
      host: api,
      refocus,
      reveal,
    });
  }
  /** `run` as a click handler that skips the click OpenCode sends right after a drag. */
  const click = (run) => () => {
    if (mode().state !== "dropped" && mode().state !== "drag") run();
  };
  /** Two presses on the same line within 400 ms. */
  function isDoubleClick(id) {
    const now = Date.now();
    const double = lastPress.id === id && now - lastPress.atMs < DOUBLE_CLICK_MS;
    lastPress = double
      ? {
          id: "",
          atMs: 0,
        }
      : {
          id,
          atMs: now,
        };
    return double;
  }
  function firstLine(settingsTab) {
    if (settingsTab === undefined) return "";
    if (settingsTab === "studio")
      return studio().surface === "sidebar" || studio().surface === "collapsed"
        ? "title"
        : "tab:" + studio().surface;
    if (pagesOf(settingsTab)) return PAGES_ID;
    if (isSurfaceTab(settingsTab)) return SWITCH_ID;
    return pageOf(settingsTab, undefined, () => {}).options[0]?.id ?? "";
  }
  /** Read settings before the first menu choice, or refresh the page already on screen. */
  async function loadServer(settingsTab) {
    try {
      await server.load();
    } catch (error) {
      api.ui.toast.show({
        variant: "error",
        title: "配额设置未加载",
        message: rpcErrorMessage(error),
      });
      return false;
    }
    if (settingsTab && tab() === settingsTab && selected() === "")
      setSelected(firstLine(settingsTab));
    return server.saved() !== undefined;
  }
  function Button(props) {
    const { text, background } = theme();
    if (tab() === "studio")
      return (() => {
        var _el$1 = _$createElement("text");
        _$setProp(_el$1, "selectable", false);
        _$insert(_el$1, () => props.label);
        _$effect(
          (_p$) => {
            var _v$11 = props.primary ? text.action.primary.selected : text.muted,
              _v$12 = click(props.run);
            _v$11 !== _p$.e && (_p$.e = _$setProp(_el$1, "fg", _v$11, _p$.e));
            _v$12 !== _p$.t && (_p$.t = _$setProp(_el$1, "onMouseUp", _v$12, _p$.t));
            return _p$;
          },
          {
            e: undefined,
            t: undefined,
          },
        );
        return _el$1;
      })();
    return (() => {
      var _el$10 = _$createElement("box");
      _$setProp(_el$10, "paddingLeft", 2);
      _$setProp(_el$10, "paddingRight", 2);
      _$setProp(_el$10, "flexShrink", 0);
      _$setProp(_el$10, "alignSelf", "flex-start");
      _$insert(
        _el$10,
        _$createComponent(Cell, {
          get fg() {
            return _$memo(() => !!props.primary)() ? text.action.primary.focused : text.base;
          },
          get children() {
            return props.label;
          },
        }),
      );
      _$effect(
        (_p$) => {
          var _v$13 = props.primary ? background.action.primary.focused : background.raised.high,
            _v$14 = click(props.run);
          _v$13 !== _p$.e && (_p$.e = _$setProp(_el$10, "backgroundColor", _v$13, _p$.e));
          _v$14 !== _p$.t && (_p$.t = _$setProp(_el$10, "onMouseUp", _v$14, _p$.t));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
        },
      );
      return _el$10;
    })();
  }
  /**
   * Layout's pages, left of the body (`rail.tsx`). A click shows a page and gives the list the
   * keyboard.
   */
  function Pages(props) {
    return _$createComponent(Show, {
      get when() {
        return pagesOf(props.tab);
      },
      children: (pages) =>
        _$createComponent(Rail, {
          get items() {
            return pages().map((page) => ({
              key: page,
              label: pageTitle(page),
              id: pageId(page),
            }));
          },
          get chosen() {
            return props.tab;
          },
          get theme() {
            return theme();
          },
          gap: PAGE_LIST_GAP,
          pick: (page) =>
            click(() => {
              props.showPage(page);
              setSelected(PAGES_ID);
            })(),
        }),
    });
  }
  /**
   * Above a Settings tab's scrolling body: the surface switch under its "Enable/disable" heading,
   * and a warning when the sidebar is hidden.
   */
  function Header(props) {
    const info = () => SETTINGS_TABS.find((item) => item.tab === props.tab) ?? SETTINGS_TABS[0];
    const surface = () => (isSurfaceTab(props.tab) ? props.tab : undefined);
    const surfaceOn = () => {
      const current = surface();
      return current === undefined || shown()[current].show;
    };
    const sidebarHidden = () =>
      props.tab !== "studio" &&
      info().watchesSidebar &&
      sidebars() === 0 &&
      sidebar().state !== "hidden-by-settings";
    const active = () => selected() === SWITCH_ID;
    return _$createComponent(Show, {
      get when() {
        return surface() || sidebarHidden();
      },
      get children() {
        var _el$11 = _$createElement("box");
        _$setProp(_el$11, "flexDirection", "column");
        _$setProp(_el$11, "flexShrink", 0);
        _$setProp(_el$11, "marginBottom", 1);
        _$insert(
          _el$11,
          _$createComponent(Show, {
            get when() {
              return surface();
            },
            get children() {
              return _$createComponent(Cell, {
                get fg() {
                  return theme().text.action.primary.selected;
                },
                bold: true,
                children: " 启用/停用",
              });
            },
          }),
          null,
        );
        _$insert(
          _el$11,
          _$createComponent(Show, {
            get when() {
              return surface();
            },
            children: (current) =>
              (() => {
                var _el$16 = _$createElement("box");
                _$setProp(_el$16, "flexShrink", 0);
                _$setProp(_el$16, "onMouseDown", () => setSelected(SWITCH_ID));
                _$insert(
                  _el$16,
                  _$createComponent(Cell, {
                    get fg() {
                      return _$memo(() => !!active())()
                        ? theme().text.action.primary.focused
                        : theme().text.base;
                    },
                    bold: true,
                    get children() {
                      return `   ${surfaceOn() ? "[x]" : "[ ]"} ${info().switchTitle}`;
                    },
                  }),
                );
                _$effect(
                  (_p$) => {
                    var _v$15 = boxId(SWITCH_ID),
                      _v$16 = active() ? theme().background.action.primary.focused : TRANSPARENT,
                      _v$17 = click(() => display.edit(surfaceEditor(current()).toggleSurface()));
                    _v$15 !== _p$.e && (_p$.e = _$setProp(_el$16, "id", _v$15, _p$.e));
                    _v$16 !== _p$.t && (_p$.t = _$setProp(_el$16, "backgroundColor", _v$16, _p$.t));
                    _v$17 !== _p$.a && (_p$.a = _$setProp(_el$16, "onMouseUp", _v$17, _p$.a));
                    return _p$;
                  },
                  {
                    e: undefined,
                    t: undefined,
                    a: undefined,
                  },
                );
                return _el$16;
              })(),
          }),
          null,
        );
        _$insert(
          _el$11,
          _$createComponent(Show, {
            get when() {
              return sidebarHidden();
            },
            get children() {
              var _el$12 = _$createElement("box"),
                _el$13 = _$createElement("text"),
                _el$14 = _$createTextNode(`侧栏已隐藏。 `);
              _$insertNode(_el$12, _el$13);
              _$setProp(_el$12, "paddingLeft", 3);
              _$setProp(_el$12, "flexDirection", "row");
              _$setProp(_el$12, "gap", 2);
              _$setProp(_el$12, "flexShrink", 0);
              _$insertNode(_el$13, _el$14);
              _$setProp(_el$13, "wrapMode", "word");
              _$setProp(_el$13, "selectable", false);
              _$setProp(_el$13, "flexShrink", 1);
              _$insert(
                _el$12,
                _$createComponent(Button, {
                  label: "\u663E\u793A\u4FA7\u680F",
                  run: () => {
                    toggleSidebar();
                    setTimeout(props.refocus, 50);
                  },
                }),
                null,
              );
              _$effect((_$p) => _$setProp(_el$13, "fg", theme().text.feedback.warning.base, _$p));
              return _el$12;
            },
          }),
          null,
        );
        return _el$11;
      },
    });
  }
  /**
   * A Settings tab's lines: its options, then the surface's providers (and rows) as a tree.
   * `showPage` shows another of Layout's pages.
   */
  function Body(props) {
    const customizing = () => props.tab === "studio";
    const toastOpen = () =>
      props.tab === "toast" || (customizing() && studio().surface === "toast");
    const snapshot = () => props.host.quota.snapshot(props.sessionID);
    const page = createMemo(() => pageOf(props.tab, snapshot(), () => props.box()?.focus()));
    const surface = () => page().surface;
    const options = () => page().options;
    const lines = createMemo(() => page().tree(props.nowMs));
    const designer = createMemo(() =>
      customizing()
        ? createStudio({
            api,
            display,
            studio,
            update: updateStudio,
            mode,
            enter,
            select: setSelected,
            selected,
            page: (key) => pageOf(key, snapshot(), () => props.box()?.focus()),
            snapshot,
            scroll: props.scroll,
            width: () => props.width,
            measured,
            now: () => props.nowMs,
            testToast: () => toasts.preview(props.sessionID, "test"),
            commands: () =>
              _$createComponent(Buttons, {
                get tab() {
                  return props.tab;
                },
                get host() {
                  return props.host;
                },
                get sessionID() {
                  return props.sessionID;
                },
                get box() {
                  return props.box;
                },
                get close() {
                  return props.close ?? (() => {});
                },
              }),
            double: isDoubleClick,
            type: (id, typed) =>
              setTyping({
                id,
                value: "",
                ...typed,
              }),
            input: (width, placeholder) =>
              _$createComponent(TypingInput, {
                width: width,
                placeholder: placeholder,
              }),
          })
        : undefined,
    );
    const selectedOption = () => options().find((line) => line.id === selected());
    const selectedLine = () => lines().find((line) => lineKey(line.id) === selected());
    /** Makes an edit of this page's surface; nothing on a page without one. */
    function editSurface(edit) {
      const current = page().editor;
      if (current) display.edit(edit(current));
    }
    /**
     * ↑↓ select the next line; past the first or last one they scroll. In Layout's page list
     * they show the page above or below.
     */
    function select(delta) {
      if (customizing()) return designer()?.step(delta);
      if (selected() === PAGES_ID) {
        stepPage(delta);
        return;
      }
      const ids = [...(pagesOf(props.tab) ? [PAGES_ID] : []), ...page().ids(lines())];
      const next = stepSelection(ids.length, ids.indexOf(selected()), delta);
      if (next === undefined) props.scroll()?.scrollBy(delta);
      else setSelected(ids[next]);
    }
    function move(delta) {
      if (customizing()) return designer()?.move(delta);
      const line = selectedLine();
      if (line) editSurface((current) => current.move(line.id, delta));
    }
    /** e or a double-click: type a color, or rename a row. */
    function startTyping() {
      if (customizing()) return designer()?.type();
      const option = selectedOption();
      if (option?.typed) {
        setTyping({
          id: option.id,
          value: "",
          ...option.typed,
        });
        return;
      }
      const line = selectedLine();
      const rename = line && page().editor?.rename(line.id);
      if (!line || !rename) return;
      setTyping({
        id: lineKey(line.id),
        value: "",
        hint: rename.hint,
        apply: (text) => display.edit(rename.apply(text)),
      });
    }
    function stopTyping() {
      setTyping(undefined);
      props.box()?.focus();
    }
    function commitTyping() {
      const current = typing();
      current?.apply(current.value);
      stopTyping();
    }
    /** ↑↓ in Layout's page list: the page above or below this one, shown at once. */
    function stepPage(delta) {
      const pages = pagesOf(props.tab) ?? [];
      const next = pages[pages.indexOf(props.tab) + delta];
      if (next) props.showPage(next);
    }
    /** →, enter or space in Layout's page list: the page's first line, its switch or first option. */
    function toFirstLine() {
      const first = surface() ? SWITCH_ID : options()[0]?.id;
      if (first) setSelected(first);
    }
    /**
     * Space or enter: to the page's lines from the page list, flip a switch, run a button, next
     * value, or show/hide a line.
     */
    function activate() {
      if (customizing()) return designer()?.activate();
      if (selected() === PAGES_ID) toFirstLine();
      else useLine(selected());
    }
    /** Space, enter or a click on a line's value; a line that takes typing starts it. */
    function useLine(id) {
      if (page().activate(id) === "type") startTyping();
    }
    /** ←/→ change the selected line's value; → in the page list goes to the page's lines. */
    function sideways(delta) {
      if (customizing()) return designer()?.sideways(delta);
      if (selected() === PAGES_ID) {
        if (delta > 0) toFirstLine();
      } else page().step(selected(), delta);
    }
    // Only the legacy list auto-previews. Studio starts a host toast on explicit request.
    createEffect(
      on(
        () => {
          if (props.tab !== "toast") return false;
          const { toast, layout, words, colors } = shown();
          return JSON.stringify({
            toast,
            layout,
            words,
            colors,
          });
        },
        (key, previous) => {
          // A menu-only update must not restart the preview as Classic leaves the screen.
          if (key && key !== previous) toasts.preview(props.sessionID);
        },
      ),
    );
    createEffect(
      on(toastOpen, (onToastPage) => {
        if (!onToastPage) return;
        toastPages += 1;
        onCleanup(() => {
          toastPages -= 1;
          if (toastPages === 0) toasts.closePreview();
        });
      }),
    );
    // Keep the selected line in view when the list is taller than its room.
    createEffect(
      on(selected, (id) => {
        queueMicrotask(() => scrollToSetting(props.scroll(), id));
      }),
    );
    // Keys work only while the window has the keyboard; they win over the window's own.
    api.keymap.layer(() => ({
      target: props.box,
      priority: KEY_LAYERS.tab,
      enabled: () => typing() === undefined && !confirming(),
      commands: [
        {
          bind: "up",
          title: "上一行",
          group: KEYS,
          run: () => select(-1),
        },
        {
          bind: "down",
          title: "下一行",
          group: KEYS,
          run: () => select(1),
        },
        ...["x", "delete"].map((bind) => ({
          bind,
          title: "隐藏所选项",
          group: KEYS,
          run: () => (customizing() ? designer()?.remove() : false),
        })),
        {
          bind: "shift+left",
          title: "左移",
          group: KEYS,
          run: () => move(-1),
        },
        {
          bind: "shift+right",
          title: "右移",
          group: KEYS,
          run: () => move(1),
        },
        {
          bind: "shift+up",
          title: "上移",
          group: KEYS,
          run: () => move(-1),
        },
        {
          bind: "shift+down",
          title: "下移",
          group: KEYS,
          run: () => move(1),
        },
        {
          bind: "alt+up",
          title: "上移",
          group: KEYS,
          run: () => move(-1),
        },
        {
          bind: "alt+down",
          title: "下移",
          group: KEYS,
          run: () => move(1),
        },
        {
          bind: "space",
          title: "使用此行",
          group: KEYS,
          run: activate,
        },
        {
          bind: "return",
          title: "使用此行",
          group: KEYS,
          run: activate,
        },
        {
          bind: "e",
          title: "输入数值或重命名行",
          group: KEYS,
          run: startTyping,
        },
        {
          bind: "left",
          title: "上一个值",
          group: KEYS,
          run: () => sideways(-1),
        },
        {
          bind: "right",
          title: "下一个值",
          group: KEYS,
          run: () => sideways(1),
        },
        {
          bind: "ctrl+r",
          title: "重置此页签或页面",
          group: KEYS,
          run: () => (customizing() ? resetPage(server, studio().surface) : page().reset()),
        },
      ],
    }));
    // While typing, the input has the keyboard: Esc only stops typing, Enter keeps the text.
    api.keymap.layer(() => ({
      target: () => typingInput,
      priority: KEY_LAYERS.typing,
      enabled: () => typing() !== undefined,
      commands: [
        {
          bind: "escape",
          title: "停止输入",
          group: KEYS,
          run: stopTyping,
        },
        {
          bind: "return",
          title: "保留",
          group: KEYS,
          run: commitTyping,
        },
      ],
    }));
    function TypingInput(inputProps) {
      return (() => {
        var _el$17 = _$createElement("input");
        _$use((element) => {
          typingInput = element;
        }, _el$17);
        _$setProp(_el$17, "flexShrink", 0);
        _$setProp(_el$17, "value", "");
        _$setProp(_el$17, "focused", true);
        _$setProp(_el$17, "onInput", (value) => {
          const current = typing();
          if (current)
            setTyping({
              ...current,
              value,
            });
        });
        _$setProp(_el$17, "onSubmit", commitTyping);
        _$effect(
          (_p$) => {
            var _v$18 = inputProps.width,
              _v$19 = inputProps.placeholder;
            _v$18 !== _p$.e && (_p$.e = _$setProp(_el$17, "width", _v$18, _p$.e));
            _v$19 !== _p$.t && (_p$.t = _$setProp(_el$17, "placeholder", _v$19, _p$.t));
            return _p$;
          },
          {
            e: undefined,
            t: undefined,
          },
        );
        return _el$17;
      })();
    }
    /** A tree line; its id never changes, so <For> keeps its view while it moves. */
    function TreeRow(rowProps) {
      const line = rowProps.line;
      const { id, providerId, row } = line();
      const key = lineKey(id);
      const active = () => selected() === key;
      const lit = active;
      const { text } = theme();
      const fg = () =>
        lit() ? text.action.primary.focused : line().muted ? text.muted : text.base;
      const labelWidth = row ? 24 : 28;
      return (() => {
        var _el$18 = _$createElement("box");
        _$setProp(_el$18, "flexDirection", "row");
        _$setProp(_el$18, "onMouseDown", (event) => {
          if (event.button !== 0 || typing()) return;
          setSelected(key);
          if (row && isDoubleClick(key)) startTyping();
        });
        _$insert(
          _el$18,
          _$createComponent(Cell, {
            get fg() {
              return text.muted;
            },
            children: row ? "     " : " ",
          }),
          null,
        );
        _$insert(
          _el$18,
          _$createComponent(Cell, {
            get fg() {
              return fg();
            },
            get onUp() {
              return click(() => editSurface((current) => current.toggleHidden(id)));
            },
            get children() {
              return line().hidden ? "显示  " : "隐藏  ";
            },
          }),
          null,
        );
        _$insert(
          _el$18,
          _$createComponent(Show, {
            get when() {
              return typing()?.id === key;
            },
            get fallback() {
              return _$createComponent(Cell, {
                get fg() {
                  return fg();
                },
                bold: !row,
                get children() {
                  return fit(line().label, labelWidth);
                },
              });
            },
            get children() {
              return _$createComponent(TypingInput, {
                width: labelWidth,
                get placeholder() {
                  return line().label;
                },
              });
            },
          }),
          null,
        );
        _$insert(
          _el$18,
          _$createComponent(Show, {
            get when() {
              return line().window;
            },
            get fallback() {
              return _$createComponent(Cell, {
                get children() {
                  return _$memo(() => !!showsRows(props.tab))() ? " " : " ".repeat(17);
                },
              });
            },
            children: (window) =>
              _$createComponent(Cell, {
                get fg() {
                  return _$memo(() => !!active())() ? fg() : text.action.primary.selected;
                },
                get onUp() {
                  return click(() => editSurface((current) => current.cycleWindow(providerId, 1)));
                },
                get children() {
                  return ` ‹ ${fit(windowTitle(window()), 11)} › `;
                },
              }),
          }),
          null,
        );
        _$insert(
          _el$18,
          _$createComponent(Cell, {
            get fg() {
              return _$memo(() => !!lit())() ? fg() : text.muted;
            },
            shrink: true,
            get children() {
              return fit(line().detail, 24);
            },
          }),
          null,
        );
        _$effect(
          (_p$) => {
            var _v$20 = boxId(key),
              _v$21 = lit() ? theme().background.action.primary.focused : TRANSPARENT;
            _v$20 !== _p$.e && (_p$.e = _$setProp(_el$18, "id", _v$20, _p$.e));
            _v$21 !== _p$.t && (_p$.t = _$setProp(_el$18, "backgroundColor", _v$21, _p$.t));
            return _p$;
          },
          {
            e: undefined,
            t: undefined,
          },
        );
        return _el$18;
      })();
    }
    return (() => {
      var _el$19 = _$createElement("box"),
        _el$21 = _$createElement("box");
      _$insertNode(_el$19, _el$21);
      _$setProp(_el$19, "flexDirection", "column");
      _$insert(
        _el$19,
        _$createComponent(Show, {
          get when() {
            return designer();
          },
          children: (current) => current().View(),
        }),
        _el$21,
      );
      _$insert(
        _el$19,
        _$createComponent(For, {
          get each() {
            return options();
          },
          children: (line, index) =>
            _$createComponent(OptionRow, {
              line: line,
              get theme() {
                return theme();
              },
              get active() {
                return selected() === line.id;
              },
              get first() {
                return index() === 0;
              },
              get barPreview() {
                return _$memo(() => line.id === "layout.bar")() ? shown() : undefined;
              },
              get width() {
                return props.width;
              },
              click: click,
              press: (event) => {
                if (event.button !== 0 || typing()) return;
                setSelected(line.id);
                if (line.typed && isDoubleClick(line.id)) startTyping();
              },
              use: () => useLine(line.id),
              get input() {
                return typing()?.id === line.id
                  ? (width) =>
                      _$createComponent(TypingInput, {
                        width: width,
                        get placeholder() {
                          return line.typed?.placeholder ?? "";
                        },
                      })
                  : undefined;
              },
            }),
        }),
        _el$21,
      );
      _$insert(
        _el$19,
        _$createComponent(Show, {
          get when() {
            return _$memo(() => !!surface())() && !snapshot();
          },
          get children() {
            return _$createComponent(Cell, {
              get fg() {
                return theme().text.muted;
              },
              children: "   配额加载中…",
            });
          },
        }),
        _el$21,
      );
      _$insert(
        _el$19,
        _$createComponent(Show, {
          get when() {
            return !server.saved();
          },
          get children() {
            return _$createComponent(Cell, {
              get fg() {
                return theme().text.muted;
              },
              children: "   设置加载中…",
            });
          },
        }),
        _el$21,
      );
      _$insert(
        _el$19,
        _$createComponent(Show, {
          get when() {
            return _$memo(() => options().length > 0)() && lines().length > 0;
          },
          get children() {
            var _el$20 = _$createElement("box");
            _$setProp(_el$20, "height", 1);
            return _el$20;
          },
        }),
        _el$21,
      );
      _$setProp(_el$21, "flexDirection", "column");
      _$insert(
        _el$21,
        _$createComponent(For, {
          get each() {
            return lines().map((line) => line.id);
          },
          children: (id) =>
            _$createComponent(Show, {
              get when() {
                return lines().find((line) => line.id === id);
              },
              children: (line) =>
                _$createComponent(TreeRow, {
                  line: line,
                }),
            }),
        }),
      );
      _$effect((_$p) => _$setProp(_el$19, "width", props.width, _$p));
      return _el$19;
    })();
  }
  function stopSearch() {
    setSearch(undefined);
    searchInput = undefined;
  }
  function canSearch(current) {
    return (
      (isSettingsTab(current) || current === "system") &&
      typing() === undefined &&
      !confirming() &&
      !search()
    );
  }
  /** One focused input and a scrolling list across all pages, including Plugin switches. */
  function Search(props) {
    let list;
    const index = createMemo(() => {
      const items = SETTINGS_TABS.flatMap((info) =>
        pageSearchItems(
          info,
          pageOf(info.tab, props.snapshot, props.refocus, true),
          shown(),
          props.nowMs,
        ),
      );
      items.push(...props.switches.map(pluginSearchItem));
      return items;
    });
    const query = createMemo(() => search()?.query ?? "");
    const hits = createMemo(() => searchSettings(index(), query()));
    const cursor = () => Math.min(search()?.cursor ?? 0, hits().length - 1);
    const resultId = (position) => `quota-search-${position}`;
    createEffect(() => {
      const at = cursor();
      if (at >= 0)
        queueMicrotask(() => {
          if (list && !list.isDestroyed) list.scrollChildIntoView(resultId(at));
        });
    });
    function move(delta) {
      const next = stepSelection(hits().length, cursor(), delta);
      if (next !== undefined)
        setSearch({
          query: query(),
          cursor: next,
        });
    }
    function jump(target = hits()[cursor()]) {
      if (!target || !search()) return;
      const useStudio =
        settingsMenu() === "new" && target.tab !== "system" && target.tab !== "providers";
      if (useStudio) {
        const result = searchStudio(studio(), target.tab, target.id, props.snapshot);
        updateStudio(result.studio);
        props.jump({
          ...target,
          tab: "studio",
        });
        enter(result.interaction);
        const id =
          target.id === SWITCH_ID
            ? result.studio.surface + ".show"
            : target.id === "toast.layout"
              ? "layout:" + shown().toast.layout
              : target.id;
        setSelected(
          shown()[result.studio.surface].hidden.includes(target.key ?? "")
            ? "restore:" + target.key
            : id,
        );
        return;
      }
      props.jump(target);
      if (target.tab !== "system") {
        setRevealed(target.id);
        setSelected(target.id);
      }
    }
    api.keymap.layer(() => ({
      target: () => searchInput,
      priority: KEY_LAYERS.typing,
      enabled: () => search() !== undefined,
      commands: [
        {
          bind: "up",
          title: "上一个匹配",
          group: KEYS,
          run: () => move(-1),
        },
        {
          bind: "down",
          title: "下一个匹配",
          group: KEYS,
          run: () => move(1),
        },
        {
          bind: "return",
          title: "前往设置",
          group: KEYS,
          run: () => jump(),
        },
        {
          bind: "escape",
          title: "关闭搜索",
          group: KEYS,
          run: () => {
            stopSearch();
            props.refocus();
          },
        },
      ],
    }));
    const { text, background } = theme();
    return (() => {
      var _el$22 = _$createElement("box"),
        _el$23 = _$createElement("box"),
        _el$24 = _$createElement("input"),
        _el$25 = _$createElement("scrollbox");
      _$insertNode(_el$22, _el$23);
      _$insertNode(_el$22, _el$25);
      _$setProp(_el$22, "flexDirection", "column");
      _$setProp(_el$22, "flexGrow", 1);
      _$setProp(_el$22, "flexBasis", 0);
      _$setProp(_el$22, "minHeight", 0);
      _$setProp(_el$22, "marginTop", 1);
      _$insertNode(_el$23, _el$24);
      _$setProp(_el$23, "flexDirection", "row");
      _$setProp(_el$23, "flexShrink", 0);
      _$setProp(_el$23, "paddingLeft", 1);
      _$setProp(_el$23, "gap", 1);
      _$insert(
        _el$23,
        _$createComponent(Cell, {
          get fg() {
            return text.action.primary.selected;
          },
          bold: true,
          children: "/",
        }),
        _el$24,
      );
      _$use((element) => {
        searchInput = element;
      }, _el$24);
      _$setProp(_el$24, "flexGrow", 1);
      _$setProp(_el$24, "focused", true);
      _$setProp(_el$24, "placeholder", "搜索设置…");
      _$setProp(_el$24, "onInput", (value) =>
        setSearch({
          query: value,
          cursor: 0,
        }),
      );
      _$setProp(_el$24, "onSubmit", () => jump());
      _$insert(
        _el$23,
        _$createComponent(Cell, {
          get fg() {
            return text.muted;
          },
          get children() {
            return _$memo(() => !!hits().length)()
              ? `${cursor() + 1}/${hits().length} `
              : "无匹配 ";
          },
        }),
        null,
      );
      _$use((element) => {
        list = element;
      }, _el$25);
      _$setProp(_el$25, "flexGrow", 1);
      _$setProp(_el$25, "flexBasis", 0);
      _$setProp(_el$25, "minHeight", 0);
      _$setProp(_el$25, "marginTop", 1);
      _$insert(
        _el$25,
        _$createComponent(For, {
          get each() {
            return hits();
          },
          children: (hit, at) => {
            const active = () => cursor() === at();
            const secondary = () => (active() ? text.action.primary.focused : text.muted);
            return (() => {
              var _el$26 = _$createElement("box");
              _$setProp(_el$26, "flexDirection", "row");
              _$setProp(_el$26, "flexShrink", 0);
              _$setProp(_el$26, "onMouseUp", () => jump(hit));
              _$insert(
                _el$26,
                _$createComponent(Cell, {
                  get fg() {
                    return _$memo(() => !!active())() ? secondary() : text.action.primary.selected;
                  },
                  get children() {
                    return ` ${fit("[" + hit.section + "]", 15)} `;
                  },
                }),
                null,
              );
              _$insert(
                _el$26,
                _$createComponent(Cell, {
                  get fg() {
                    return _$memo(() => !!active())() ? secondary() : text.base;
                  },
                  get bold() {
                    return active();
                  },
                  get children() {
                    return hit.title;
                  },
                }),
                null,
              );
              _$insert(
                _el$26,
                _$createComponent(Cell, {
                  get fg() {
                    return secondary();
                  },
                  shrink: true,
                  get children() {
                    return `  ${hit.value || hit.key}`;
                  },
                }),
                null,
              );
              _$effect(
                (_p$) => {
                  var _v$24 = resultId(at()),
                    _v$25 = active() ? background.action.primary.focused : TRANSPARENT;
                  _v$24 !== _p$.e && (_p$.e = _$setProp(_el$26, "id", _v$24, _p$.e));
                  _v$25 !== _p$.t && (_p$.t = _$setProp(_el$26, "backgroundColor", _v$25, _p$.t));
                  return _p$;
                },
                {
                  e: undefined,
                  t: undefined,
                },
              );
              return _el$26;
            })();
          },
        }),
      );
      _$effect(
        (_p$) => {
          var _v$22 = background.raised.high,
            _v$23 = query();
          _v$22 !== _p$.e && (_p$.e = _$setProp(_el$23, "backgroundColor", _v$22, _p$.e));
          _v$23 !== _p$.t && (_p$.t = _$setProp(_el$24, "value", _v$23, _p$.t));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
        },
      );
      return _el$22;
    })();
  }
  /**
   * The bottom bar of a Settings tab: Close, or Save and Discard, or the "Keep your changes?"
   * question, which also shows on the other tabs when closing asks it.
   */
  function Buttons(props) {
    const settingsTab = () => (isSettingsTab(props.tab) ? props.tab : undefined);
    const warning = () => theme().text.feedback.warning.base;
    async function save() {
      try {
        await server.save();
      } catch (error) {
        const message = rpcErrorMessage(error);
        api.ui.toast.show({
          variant: "error",
          title: "配额设置未保存",
          message,
        });
        return;
      }
      setConfirming(false);
      // Closing discards the draft, including any edits made after Save started.
      if (!dirty()) props.close();
      api.ui.toast.show({
        variant: "success",
        title: "配额设置已保存",
        message: "已保存到 settings.jsonc。",
        duration: 4_000,
      });
    }
    /** Drops the changes; from the "Keep your changes?" question it also closes the window. */
    const discardChanges = () => {
      discard();
      if (!confirming()) return;
      setConfirming(false);
      props.close();
    };
    api.keymap.layer(() => ({
      target: props.box,
      priority: KEY_LAYERS.save,
      enabled: () => typing() === undefined && (settingsTab() !== undefined || dirty()),
      commands: [
        {
          bind: "ctrl+s",
          title: "保存",
          group: KEYS,
          run: () => void save(),
        },
      ],
    }));
    // While the bottom bar asks about unsaved changes: d drops them, Esc goes back to editing.
    api.keymap.layer(() => ({
      target: props.box,
      priority: KEY_LAYERS.confirmClose,
      enabled: () => confirming() && typing() === undefined,
      commands: [
        {
          bind: "d",
          title: "放弃更改",
          group: KEYS,
          run: discardChanges,
        },
        {
          bind: "escape",
          title: "继续编辑",
          group: KEYS,
          run: () => setConfirming(false),
        },
      ],
    }));
    return _$createComponent(Show, {
      get when() {
        return settingsTab() !== undefined || confirming();
      },
      get children() {
        return _$createComponent(Show, {
          get when() {
            return !confirming();
          },
          get fallback() {
            return [
              _$createComponent(Cell, {
                get fg() {
                  return warning();
                },
                bold: true,
                children: "\u4FDD\u7559\u66F4\u6539\uFF1F",
              }),
              _$createComponent(Button, {
                label: "\u4FDD\u5B58",
                primary: true,
                run: () => void save(),
              }),
              _$createComponent(Button, {
                label: "\u653E\u5F03",
                run: discardChanges,
              }),
              _$createComponent(Button, {
                label: "\u7EE7\u7EED\u7F16\u8F91",
                run: () => setConfirming(false),
              }),
            ];
          },
          get children() {
            return [
              _$createComponent(Show, {
                get when() {
                  return dirty();
                },
                get fallback() {
                  return _$createComponent(Button, {
                    label: "\u5173\u95ED",
                    primary: true,
                    get run() {
                      return props.close;
                    },
                  });
                },
                get children() {
                  return [
                    _$createComponent(Button, {
                      label: "\u4FDD\u5B58",
                      primary: true,
                      run: () => void save(),
                    }),
                    _$createComponent(Button, {
                      label: "\u653E\u5F03",
                      run: discardChanges,
                    }),
                  ];
                },
              }),
              _$createComponent(Show, {
                get when() {
                  return _$memo(() => settingsTab() === "studio")() ? undefined : settingsTab();
                },
                children: (current) =>
                  _$createComponent(Button, {
                    get label() {
                      return resetLabel(current());
                    },
                    run: () => resetPage(server, current()),
                  }),
              }),
              _$createComponent(Show, {
                get when() {
                  return _$memo(() => settingsTab() === "toast")() && shown().toast.show;
                },
                get children() {
                  return _$createComponent(Button, {
                    label: "\u663E\u793A\u901A\u77E5",
                    run: () => toasts.preview(props.sessionID),
                  });
                },
              }),
              _$createComponent(Cell, {
                get fg() {
                  return warning();
                },
                get children() {
                  return dirty() ? " 未保存" : "";
                },
              }),
            ];
          },
        });
      },
    });
  }
  return {
    /** The keyboard list line selected on `surface`'s tab, which that surface marks. */
    marked(surface) {
      const id = selected();
      return tab() === surface && id.startsWith("line:") ? id.slice("line:".length) : undefined;
    },
    /** Sidebar shows the panel expanded and Collapsed collapsed; undefined = as the user left it. */
    panelOpen() {
      if (currentSurface() === "sidebar") return true;
      return currentSurface() === "collapsed" ? false : undefined;
    },
    /** A sidebar panel mounts; the returned function unmounts it. */
    sidebarShown() {
      setSidebars((count) => count + 1);
      return () => setSidebars((count) => count - 1);
    },
    sidebarOnScreen: () => sidebars() > 0,
    restoreSidebar,
    tabOpen: (surface) => currentSurface() === surface,
    studioSurface: () => (tab() === "studio" ? studio().surface : undefined),
    measureSurface(surface, width) {
      setMeasured((old) =>
        old[surface] === width
          ? old
          : {
              ...old,
              [surface]: width,
            },
      );
    },
    Search,
    canSearch,
    searching: () => search() !== undefined,
    startSearch(current) {
      if (!canSearch(current)) return false;
      setSearch({
        query: "",
        cursor: 0,
      });
    },
    stopSearch,
    /** A line takes typing, so the window's own keys rest. */
    typing: () => typing() !== undefined,
    settingsMenu,
    /** A warm menu opens synchronously. Only the first request needs to wait for a choice. */
    initialMenuLoad: () => (server.saved() ? undefined : loadServer()),
    /** A Plugin switch's label; undefined until the server answers. */
    savedSwitch(key) {
      if (!server.saved()) return undefined;
      if (key === "system.settingsMenu") return settingsMenu() === "classic" ? "旧" : "新";
      return server.value(key) === true ? "开" : "关";
    },
    /** Each Plugin control has two values. Save only its next value, leaving the draft alone. */
    saveSwitch(key) {
      if (key === "system.settingsMenu") {
        const next = settingsMenu() === "classic" ? "new" : "classic";
        return server.saveNow(key, next);
      }
      return server.saveNow(key, server.value(key) !== true);
    },
    /** Reads the saved settings again, for Plugin's switches. */
    loadSaved: () => server.load(),
    /**
     * The window shows `next`; undefined when it closed, which drops the changes. Any tab
     * change stops typing, so the window gets its keys back.
     */
    setTab(next, refresh = true) {
      if (tab() === "studio" && next !== "studio") {
        restoreSidebar();
        toasts.closePreview();
      }
      // Both views can stay on Toast, but only Classic owns the automatic preview.
      if (tab() === "toast" && next === "studio") toasts.closePreview();
      stopSearch();
      setRevealed(undefined);
      enter({
        state: "browse",
      });
      typingInput = undefined;
      // The window owns this decision across tab changes and composer redraws.
      if (next === "studio" && sidebar().state === "idle") {
        setSidebar(
          sidebars() > 0 && toggleSidebar()
            ? {
                state: "hidden-by-settings",
              }
            : {
                state: "unchanged",
              },
        );
      }
      if (next === undefined) {
        updateStudio(studioFor());
        discard();
        setConfirming(false);
      }
      const settingsTab = isSettingsTab(next) ? next : undefined;
      if (settingsTab !== tab()) setSelected(firstLine(settingsTab));
      setTabNow(settingsTab);
      if (settingsTab && refresh) void loadServer(settingsTab);
    },
    /** Esc or Close: true while there are unsaved changes; the bottom bar then asks about them. */
    askBeforeClose() {
      if (!dirty()) return false;
      setConfirming(true);
      return true;
    },
    /** A press anywhere in the window: clicks count again after a drag, and typing goes on. */
    pressed() {
      if (mode().state === "dropped")
        enter({
          state: "browse",
        });
      if (typing()) typingInput?.focus();
      if (search()) searchInput?.focus();
    },
    click,
    /** The keyboard hint, or undefined for the window's own. */
    hint(windowTab, hasKeyboard) {
      const current = typing();
      if (current) return current.hint;
      if (!hasKeyboard) return undefined;
      if (confirming()) return "ctrl+s 保存 · d 放弃更改 · esc 继续编辑";
      if (!isSettingsTab(windowTab)) return undefined;
      const reset = `ctrl+r 重置`;
      const end = `↑↓ 选择 · tab 下一页签 · ctrl+s 保存 · ${reset} · esc 关闭`;
      if (windowTab === "studio")
        return "↑↓ 选择 · ←→ 更改 · 拖动 / shift+方向键移动 · x/del 隐藏 · e 编辑 · ctrl+s 保存 · esc 关闭";
      if ((tab() === windowTab ? selected() : firstLine(windowTab)) === PAGES_ID) {
        return `↑↓ 切换页面 · → 或回车进入页面各行 · tab 下一页签 · ctrl+s 保存 · ${reset} · esc 关闭`;
      }
      if (windowTab === "layout") return `‹ › 或 ←/→ 更改 · ${end}`;
      if (windowTab === "providers") {
        return `‹ › 或 ←/→ 更改 · 空格勾选服务商或切换开关 · 双击数字（或 e）输入 · ${end}`;
      }
      if (!isSurfaceTab(windowTab)) {
        return `‹ › 或 ←/→ 更改 · 双击颜色（或 e）输入自定义 · ${end}`;
      }
      const rowsTab = showsRows(windowTab);
      const moving = "shift+↑↓ 移动";
      const naming = rowsTab ? "双击行（或 e）重命名" : "‹ › 选择时间窗口";
      return `${moving} · 空格 显示/隐藏 · ${naming} · ${end}`;
    },
    Pages,
    Header,
    Body,
    Buttons,
  };
}
