import { StyledText, fg } from "@opentui/core";
import { setProp as _$setProp } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { use as _$use } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { createRenderEffect } from "solid-js";
import { panelToneColor } from "./tone.js";
/**
 * One panel or sidebar line. A line with `parts` is rendered as coloured runs;
 * a plain line stays one run in its own tone. The content is replaced through
 * the renderable property because this OpenTUI build appends StyledText
 * children on every update instead of replacing them.
 */
export function TuiPanelLine(props) {
  const parts = () =>
    props.line.parts ?? [
      {
        text: props.line.text,
        tone: props.line.tone,
      },
    ];
  let node;
  const element = (() => {
    var _el$ = _$createElement("text");
    _$use((target) => {
      node = target;
    }, _el$);
    _$effect(
      (_p$) => {
        var _v$ = props.id,
          _v$2 = props.bg,
          _v$3 = props.attributes;
        _v$ !== _p$.e && (_p$.e = _$setProp(_el$, "id", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = _$setProp(_el$, "bg", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = _$setProp(_el$, "attributes", _v$3, _p$.a));
        return _p$;
      },
      {
        e: undefined,
        t: undefined,
        a: undefined,
      },
    );
    return _el$;
  })();
  createRenderEffect(() => {
    const rendered = node;
    if (rendered === undefined) return;
    const runs = parts();
    rendered.content = runs.every((part) => part.text === "")
      ? ""
      : new StyledText(
          runs.map((part) =>
            fg(panelToneColor(props.theme, part.tone ?? props.line.tone))(part.text),
          ),
        );
  });
  return element;
}
