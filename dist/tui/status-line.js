import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import { columnsOf } from "../view/columns.js";
import {
  bigStatusLine,
  lineText,
  statusLayout,
  statusLineInput,
  statusLineWidth,
  statusMarkers,
} from "../view/text.js";
import { EDITING_NOTE, LineText } from "./sidebar.js";
import { roleColor } from "./theme.js";
/**
 * The status line shows next to a session's message box: it is on, and its Settings tab is open,
 * it shows next to the sidebar, or no sidebar panel with quota is on screen.
 */
export function statusLineShows(host) {
  const settings = host.display();
  if (!settings.statusLine.show) return false;
  const sidebarQuota = host.editing.sidebarOnScreen() && settings.sidebar.show;
  return host.editing.tabOpen("statusLine") || settings.statusLine.withSidebar || !sidebarQuota;
}
/**
 * The flex basis of the status line's box: the width it asks for before the free room is
 * shared. OpenCode's session footer cuts its folder name to the room that name had at the last
 * layout, so at start a long folder name keeps all the free room, and a box with basis 0 stays
 * empty. With this basis the folder name gives room back: `wanted` columns (the line's
 * narrowest form), but never more than a third of the footer row, nor more than the
 * `statusLine.width` setting (0: no limit). The box still shrinks with the folder name when the
 * row is too narrow for both.
 */
export function statusLineBasis(wanted, rowWidth, maxWidth) {
  const third = Math.floor(rowWidth / 3);
  const limit = maxWidth > 0 ? Math.min(third, maxWidth) : third;
  return Math.max(0, Math.min(wanted, limit));
}
export function StatusLine(props) {
  const host = props.host;
  onCleanup(host.quota.watch(props.sessionID));
  const [room, setRoom] = createSignal(0);
  // The width of the row the box sits in, read when the box is measured.
  const [rowWidth, setRowWidth] = createSignal(0);
  const [start, setStart] = createSignal(0);
  const [nowMs, setNowMs] = createSignal(Date.now());
  const clock = setInterval(() => setNowMs(Date.now()), 60_000);
  onCleanup(() => clearInterval(clock));
  const display = () => host.display();
  const input = () => {
    const snapshot = host.quota.snapshot(props.sessionID);
    return snapshot && statusLineInput(snapshot, display(), nowMs());
  };
  const quiet = () => host.editing.studioSurface?.() === "statusLine";
  const big = () => display().statusLine.detail === "one";
  const layout = () => {
    const current = input();
    // The room is 0 until OpenCode measures the box: no markers on their own before that.
    if (!current || big() || room() === 0) return undefined;
    const detail = display().statusLine.detail;
    return statusLayout(current, room(), start(), detail === "one" ? "auto" : detail);
  };
  const count = () => input()?.groups.length ?? 0;
  const step = (delta) => setStart(Math.max(0, Math.min(count() - 1, start() + delta)));
  const color = (role) => roleColor(host.theme(), display(), role);
  // The narrowest whole line: every provider at "% only", or the big bar's one provider.
  const narrowest = (current) => {
    if (!big()) return statusLineWidth(current, "numbers");
    const line = bigStatusLine(current);
    return line ? columnsOf(lineText(line)) : 0;
  };
  const basis = () => {
    if (quiet()) return columnsOf(EDITING_NOTE) + 1;
    const current = input();
    if (!current || current.groups.length === 0) return 0;
    // One spare column, like `room` below.
    const wanted = narrowest(current) + 1;
    return statusLineBasis(
      wanted,
      rowWidth() || (props.terminalWidth?.() ?? 0),
      display().statusLine.width,
    );
  };
  const marked = () => host.editing.marked("statusLine");
  // The provider selected on the Settings tab scrolls into view.
  createEffect(() => {
    const index = input()?.groups.findIndex((group) => group.providerId === marked()) ?? -1;
    const current = layout();
    if (index < 0 || !current || room() === 0) return;
    if (index < current.start || index >= current.start + current.shown.length) setStart(index);
  });
  // Optional: page through by itself every few seconds.
  createEffect(() => {
    const seconds = display().statusLine.autoScrollSeconds;
    if (!seconds) return;
    const timer = setInterval(() => {
      const current = layout();
      if (!current) return;
      setStart(current.hiddenAfter > 0 ? current.start + current.shown.length : 0);
    }, seconds * 1000);
    onCleanup(() => clearInterval(timer));
  });
  return (() => {
    var _el$ = _$createElement("box");
    _$setProp(_el$, "flexDirection", "row");
    _$setProp(_el$, "justifyContent", "flex-end");
    _$setProp(_el$, "minWidth", 0);
    _$setProp(_el$, "overflow", "hidden");
    _$setProp(_el$, "onSizeChange", function () {
      // In OpenCode's footer the box can end up one column narrower than measured here
      // (seen at 200 columns), which cut the first letter; one spare column avoids it.
      const width = props.above ? this.width : Math.max(0, this.width - 1);
      const row = this.parent?.width ?? 0;
      queueMicrotask(() => {
        setRoom(width);
        if (width > 0 && props.sessionID)
          host.editing.measureSurface?.(props.above ? "above" : "statusLine", width);
        setRowWidth(row);
      });
    });
    _$setProp(_el$, "onMouseScroll", (event) => {
      const direction = event.scroll?.direction;
      if (direction === "down" || direction === "right") step(1);
      if (direction === "up" || direction === "left") step(-1);
    });
    _$insert(
      _el$,
      _$createComponent(Show, {
        get when() {
          return _$memo(() => !!(!quiet() && big()))() ? input() : undefined;
        },
        children: (current) =>
          // The room is 0 until OpenCode measures the box; until then the line is drawn whole.
          _$createComponent(Show, {
            get when() {
              return bigStatusLine(current(), room() || undefined);
            },
            children: (line) =>
              _$createComponent(LineText, {
                get line() {
                  return line();
                },
                host: host,
                get marked() {
                  return line().id === marked();
                },
              }),
          }),
      }),
      null,
    );
    _$insert(
      _el$,
      _$createComponent(Show, {
        get when() {
          return _$memo(() => !!!quiet())() ? layout() : undefined;
        },
        children: (current) => [
          _$createComponent(Show, {
            get when() {
              return statusMarkers(current()).before;
            },
            children: (marker) =>
              (() => {
                var _el$3 = _$createElement("text");
                _$setProp(_el$3, "wrapMode", "none");
                _$setProp(_el$3, "flexShrink", 0);
                _$setProp(_el$3, "selectable", false);
                _$setProp(_el$3, "onMouseUp", () => step(-1));
                _$insert(_el$3, marker);
                _$effect((_$p) => _$setProp(_el$3, "fg", color("arrows"), _$p));
                return _el$3;
              })(),
          }),
          _$memo(() =>
            current().shown.map((line, index) => [
              _$createComponent(Show, {
                when: index > 0,
                get children() {
                  var _el$4 = _$createElement("text");
                  _$setProp(_el$4, "wrapMode", "none");
                  _$setProp(_el$4, "flexShrink", 0);
                  _$setProp(_el$4, "selectable", false);
                  _$insert(_el$4, () => display().layout.separator);
                  _$effect((_$p) => _$setProp(_el$4, "fg", color("separator"), _$p));
                  return _el$4;
                },
              }),
              _$createComponent(LineText, {
                line: line,
                host: host,
                get marked() {
                  return line.id === marked();
                },
              }),
            ]),
          ),
          _$createComponent(Show, {
            get when() {
              return statusMarkers(current()).after;
            },
            children: (marker) =>
              (() => {
                var _el$5 = _$createElement("text");
                _$setProp(_el$5, "wrapMode", "none");
                _$setProp(_el$5, "flexShrink", 0);
                _$setProp(_el$5, "selectable", false);
                _$setProp(_el$5, "onMouseUp", () => step(1));
                _$insert(_el$5, marker);
                _$effect((_$p) => _$setProp(_el$5, "fg", color("arrows"), _$p));
                return _el$5;
              })(),
          }),
        ],
      }),
      null,
    );
    _$insert(
      _el$,
      _$createComponent(Show, {
        get when() {
          return quiet();
        },
        get children() {
          var _el$2 = _$createElement("text");
          _$setProp(_el$2, "selectable", false);
          _$setProp(_el$2, "wrapMode", "none");
          _$insert(_el$2, EDITING_NOTE);
          _$effect((_$p) => _$setProp(_el$2, "fg", host.theme().text.muted, _$p));
          return _el$2;
        },
      }),
      null,
    );
    _$effect(
      (_p$) => {
        var _v$ = props.above ? "100%" : undefined,
          _v$2 = props.above ? 1 : undefined,
          _v$3 = props.above ? "flex-end" : "auto",
          _v$4 = props.above ? 0 : 1000,
          _v$5 = props.above ? 0 : 1,
          _v$6 = props.above ? "auto" : basis(),
          _v$7 = quiet() ? undefined : display().statusLine.width || undefined;
        _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "width", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = _$setProp(_el$, "height", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = _$setProp(_el$, "alignSelf", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = _$setProp(_el$, "flexGrow", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = _$setProp(_el$, "flexShrink", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = _$setProp(_el$, "flexBasis", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = _$setProp(_el$, "maxWidth", _v$7, _p$.s));
        return _p$;
      },
      {
        e: undefined,
        t: undefined,
        a: undefined,
        o: undefined,
        i: undefined,
        n: undefined,
        s: undefined,
      },
    );
    return _el$;
  })();
}
/**
 * The bottom of Home: the maintainer notice line, then the status line when it is on for Home.
 * Home has its own switch (`statusLine.home`); the one for sessions does not hide it.
 */
export function HomeFooter(props) {
  const host = props.host;
  onCleanup(host.quota.watchHome());
  const showStatus = () => host.display().statusLine.home;
  return _$createComponent(Show, {
    get when() {
      return host.quota.homeLine() || showStatus();
    },
    get children() {
      var _el$6 = _$createElement("box");
      _$setProp(_el$6, "flexDirection", "row");
      _$setProp(_el$6, "gap", 2);
      _$setProp(_el$6, "flexShrink", 1);
      _$setProp(_el$6, "minWidth", 0);
      _$insert(
        _el$6,
        _$createComponent(Show, {
          get when() {
            return host.quota.homeLine();
          },
          get children() {
            var _el$7 = _$createElement("text");
            _$setProp(_el$7, "wrapMode", "none");
            _$setProp(_el$7, "flexShrink", 0);
            _$insert(_el$7, () => host.quota.homeLine());
            _$effect((_$p) => _$setProp(_el$7, "fg", host.theme().text.muted, _$p));
            return _el$7;
          },
        }),
        null,
      );
      _$insert(
        _el$6,
        _$createComponent(Show, {
          get when() {
            return showStatus();
          },
          get children() {
            return _$createComponent(StatusLine, {
              host: host,
            });
          },
        }),
        null,
      );
      _$effect(
        (_p$) => {
          var _v$8 = showStatus() ? 1000 : 0,
            _v$9 = showStatus() ? 0 : "auto";
          _v$8 !== _p$.e && (_p$.e = _$setProp(_el$6, "flexGrow", _v$8, _p$.e));
          _v$9 !== _p$.t && (_p$.t = _$setProp(_el$6, "flexBasis", _v$9, _p$.t));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
        },
      );
      return _el$6;
    },
  });
}
