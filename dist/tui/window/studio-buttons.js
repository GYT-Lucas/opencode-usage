import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { insert as _$insert } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { For, Show } from "solid-js";
import { columnsOf } from "../../view/columns.js";
import { fit } from "../../view/format.js";
export function studioButtons(props) {
  const { theme, selected, select, mode } = props;
  const accent = () => theme().text.action.primary.selected;
  const background = (button) =>
    selected() === button.id ? theme().background.action.primary.focused : undefined;
  const color = (button) =>
    selected() === button.id
      ? theme().text.action.primary.focused
      : button.active
        ? accent()
        : button.muted
          ? theme().text.muted
          : theme().text.base;
  function press(button, event) {
    if (event.button !== 0 || !props.ready()) return;
    select(button.id);
    if (button.option?.typed && props.double(button.id)) props.type(button.id);
  }
  function release(button, event, delta) {
    if (!props.clickAllowed() || (event && event.button !== 0)) return;
    select(button.id);
    props.action(button.id, delta);
  }
  function Links(input) {
    return _$createComponent(For, {
      get each() {
        return input.actions;
      },
      children: (button, index) => [
        _$createComponent(Show, {
          get when() {
            return _$memo(() => index() > 0)() && input.separator;
          },
          get children() {
            var _el$ = _$createElement("text");
            _$setProp(_el$, "selectable", false);
            _$insert(_el$, () => input.separator);
            _$effect((_$p) => _$setProp(_el$, "fg", theme().text.muted, _$p));
            return _el$;
          },
        }),
        (() => {
          var _el$2 = _$createElement("text");
          _$setProp(_el$2, "selectable", false);
          _$setProp(_el$2, "onMouseDown", (event) => {
            press(button, event);
          });
          _$setProp(_el$2, "onMouseUp", (event) => {
            event?.stopPropagation?.();
            release(button, event);
          });
          _$insert(_el$2, () => button.label);
          _$effect(
            (_p$) => {
              var _v$ = "quota-settings." + button.id,
                _v$2 = color(button),
                _v$3 = background(button);
              _v$ !== _p$.e && (_p$.e = _$setProp(_el$2, "id", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = _$setProp(_el$2, "fg", _v$2, _p$.t));
              _v$3 !== _p$.a && (_p$.a = _$setProp(_el$2, "bg", _v$3, _p$.a));
              return _p$;
            },
            {
              e: undefined,
              t: undefined,
              a: undefined,
            },
          );
          return _el$2;
        })(),
      ],
    });
  }
  function Field(input) {
    const button = input.button;
    const editing = () => {
      const state = mode();
      return state.state === "rename" && state.input.id === button.id;
    };
    const swatch = () => (button.option?.run ? undefined : button.option?.swatches?.()[0]);
    const arrows = !!button.cycle && button.toggle === undefined && !button.choices;
    const value = button.value ?? "";
    const room = () => Math.max(1, props.width() - (swatch() ? 2 : 0) - (arrows ? 5 : 1));
    const labelRoom = () =>
      Math.max(1, room() - Math.min(columnsOf(value), Math.floor(room() / 2)));
    const labelWidth = () => Math.min(columnsOf(button.label), labelRoom());
    const arrow = (delta) => (event) => {
      event.stopPropagation();
      release(button, event, delta);
    };
    return (() => {
      var _el$3 = _$createElement("box"),
        _el$4 = _$createElement("text");
      _$insertNode(_el$3, _el$4);
      _$setProp(_el$3, "flexDirection", "row");
      _$setProp(_el$3, "flexWrap", "wrap");
      _$setProp(_el$3, "justifyContent", "space-between");
      _$setProp(_el$3, "flexShrink", 0);
      _$setProp(_el$3, "columnGap", 1);
      _$setProp(_el$3, "onMouseDown", (event) => press(button, event));
      _$setProp(_el$3, "onMouseUp", (event) => release(button, event));
      _$setProp(_el$4, "selectable", false);
      _$setProp(_el$4, "wrapMode", "none");
      _$insert(
        _el$4,
        _$createComponent(Show, {
          get when() {
            return swatch();
          },
          get children() {
            var _el$5 = _$createElement("span");
            _$insertNode(_el$5, _$createTextNode(`■ `));
            _$effect((_$p) =>
              _$setProp(
                _el$5,
                "style",
                {
                  fg: swatch(),
                },
                _$p,
              ),
            );
            return _el$5;
          },
        }),
        null,
      );
      _$insert(_el$4, () => fit(button.label, labelWidth()), null);
      _$insert(
        _el$3,
        _$createComponent(Show, {
          get when() {
            return editing();
          },
          get fallback() {
            return (() => {
              var _el$7 = _$createElement("box");
              _$setProp(_el$7, "flexDirection", "row");
              _$setProp(_el$7, "flexShrink", 0);
              _$insert(
                _el$7,
                _$createComponent(Show, {
                  get when() {
                    return button.choices;
                  },
                  get fallback() {
                    return [
                      _$createComponent(Show, {
                        when: arrows,
                        get children() {
                          var _el$8 = _$createElement("text"),
                            _el$9 = _$createTextNode(`‹ `);
                          _$insertNode(_el$8, _el$9);
                          _$setProp(_el$8, "selectable", false);
                          _$effect(
                            (_p$) => {
                              var _v$7 = accent(),
                                _v$8 = arrow(-1);
                              _v$7 !== _p$.e && (_p$.e = _$setProp(_el$8, "fg", _v$7, _p$.e));
                              _v$8 !== _p$.t &&
                                (_p$.t = _$setProp(_el$8, "onMouseUp", _v$8, _p$.t));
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
                      (() => {
                        var _el$1 = _$createElement("text");
                        _$setProp(_el$1, "selectable", false);
                        _$setProp(_el$1, "wrapMode", "none");
                        _$insert(_el$1, () =>
                          fit(
                            value,
                            Math.max(0, Math.min(columnsOf(value), room() - labelWidth())),
                          ),
                        );
                        _$effect((_$p) =>
                          _$setProp(
                            _el$1,
                            "fg",
                            button.toggle
                              ? accent()
                              : button.toggle === false
                                ? theme().text.muted
                                : color(button),
                            _$p,
                          ),
                        );
                        return _el$1;
                      })(),
                      _$createComponent(Show, {
                        when: arrows,
                        get children() {
                          var _el$10 = _$createElement("text"),
                            _el$11 = _$createTextNode(` ›`);
                          _$insertNode(_el$10, _el$11);
                          _$setProp(_el$10, "selectable", false);
                          _$effect(
                            (_p$) => {
                              var _v$9 = accent(),
                                _v$0 = arrow(1);
                              _v$9 !== _p$.e && (_p$.e = _$setProp(_el$10, "fg", _v$9, _p$.e));
                              _v$0 !== _p$.t &&
                                (_p$.t = _$setProp(_el$10, "onMouseUp", _v$0, _p$.t));
                              return _p$;
                            },
                            {
                              e: undefined,
                              t: undefined,
                            },
                          );
                          return _el$10;
                        },
                      }),
                    ];
                  },
                  children: (choices) =>
                    _$createComponent(Links, {
                      get actions() {
                        return choices();
                      },
                      separator: "  \xB7  ",
                    }),
                }),
              );
              return _el$7;
            })();
          },
          children: (_editing) => props.input(16, button.option?.typed?.placeholder ?? ""),
        }),
        null,
      );
      _$effect(
        (_p$) => {
          var _v$4 = "quota-settings." + button.id,
            _v$5 = background(button),
            _v$6 = color(button);
          _v$4 !== _p$.e && (_p$.e = _$setProp(_el$3, "id", _v$4, _p$.e));
          _v$5 !== _p$.t && (_p$.t = _$setProp(_el$3, "backgroundColor", _v$5, _p$.t));
          _v$6 !== _p$.a && (_p$.a = _$setProp(_el$4, "fg", _v$6, _p$.a));
          return _p$;
        },
        {
          e: undefined,
          t: undefined,
          a: undefined,
        },
      );
      return _el$3;
    })();
  }
  function Fields(input) {
    return (() => {
      var _el$13 = _$createElement("box");
      _$setProp(_el$13, "flexDirection", "column");
      _$setProp(_el$13, "flexShrink", 0);
      _$insert(
        _el$13,
        _$createComponent(For, {
          get each() {
            return input.actions;
          },
          children: (button) =>
            _$createComponent(Field, {
              button: button,
            }),
        }),
      );
      _$effect((_$p) => _$setProp(_el$13, "rowGap", input.compact ? 0 : 1, _$p));
      return _el$13;
    })();
  }
  return {
    Links,
    Fields,
  };
}
