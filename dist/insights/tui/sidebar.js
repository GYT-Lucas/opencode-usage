import { insert as _$insert } from "@opentui/solid";
import { effect as _$effect } from "@opentui/solid";
import { createTextNode as _$createTextNode } from "@opentui/solid";
import { insertNode as _$insertNode } from "@opentui/solid";
import { memo as _$memo } from "@opentui/solid";
import { createComponent as _$createComponent } from "@opentui/solid";
import { setProp as _$setProp } from "@opentui/solid";
import { createElement as _$createElement } from "@opentui/solid";
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { goSidebarLines } from "../shared/lib/panel-data.js";
import { usageApi } from "./rpc-client.js";
import { TuiPanelLine } from "./tui-line.js";
export function TurnsSidebar(props) {
  const [data, setData] = createSignal(undefined);
  const [error, setError] = createSignal(undefined);
  const [loading, setLoading] = createSignal(false);
  let generation = 0;
  createEffect(() => {
    props.deps.refresh();
    const input = {
      sessionID: props.sessionID,
      limit: props.deps.limit(),
      width: props.deps.budget ?? 34,
    };
    const current = ++generation;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    setLoading(true);
    void usageApi(props.ctx.client, props.ctx.location)
      .turns(input, controller.signal)
      .then((result) => {
        if (current !== generation) return;
        setData(result);
        setError(undefined);
      })
      .catch((cause) => {
        if (current !== generation) return;
        setError(cause);
      })
      .finally(() => {
        if (current === generation) setLoading(false);
      });
  });
  const lines = createMemo(() => {
    const budget = props.deps.budget ?? 34;
    const quotaLines =
      props.quota === undefined
        ? []
        : goSidebarLines(props.quota(), Date.now(), budget, props.quotaName);
    const result = data();
    if (result === undefined) {
      if (error() !== undefined)
        return [
          ...quotaLines,
          {
            text: "用量历史不可用",
            tone: "muted",
          },
        ];
      return quotaLines;
    }
    return [
      ...(quotaLines.length > 0
        ? [
            ...quotaLines,
            {
              text: "",
              tone: "muted",
            },
          ]
        : []),
      ...result.summary,
      {
        text: "回合",
        tone: "accent",
      },
      ...result.history,
    ];
  });
  return (() => {
    var _el$ = _$createElement("box");
    _$setProp(_el$, "flexDirection", "column");
    _$setProp(_el$, "paddingLeft", 1);
    _$setProp(_el$, "paddingRight", 1);
    _$insert(
      _el$,
      _$createComponent(For, {
        get each() {
          return lines();
        },
        children: (line) =>
          _$createComponent(TuiPanelLine, {
            line: line,
            get theme() {
              return props.ctx.theme;
            },
          }),
      }),
      null,
    );
    _$insert(
      _el$,
      _$createComponent(Show, {
        get when() {
          return _$memo(() => !!loading())() && data() !== undefined;
        },
        get children() {
          var _el$2 = _$createElement("text");
          _$insertNode(_el$2, _$createTextNode(`…`));
          _$effect((_$p) => _$setProp(_el$2, "fg", props.ctx.theme.text.muted, _$p));
          return _el$2;
        },
      }),
      null,
    );
    return _el$;
  })();
}
