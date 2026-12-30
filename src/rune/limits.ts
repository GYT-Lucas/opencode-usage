import { en } from "../gui/i18n.js";
import {
  displayOf,
  limitCards,
  sessionStrip,
  type GuiDisplay,
  type LimitCard,
} from "../gui/limits-model.js";
import type { SurfaceSettings } from "../settings/display.js";
import { percentText } from "../view/format.js";
import type { RuneNode, RuneServices } from "./host-types.js";
import { grid, quotaRow } from "./rows.js";
import type { Screen } from "./surfaces.js";
import { body, ink, ui } from "./theme.js";

const raised = { border: "border-weak", borderWidth: 1, radius: 12, fill: "surface-1", pad: 9 };

function legend(display: GuiDisplay, settings: SurfaceSettings) {
  const { colors, words } = display;
  const limit = (left: number) =>
    en[words.percent === "used" ? "legend.above" : "legend.below"].replace(
      "{{percent}}",
      percentText(words, left, true),
    );
  const pace = colors.levelBy === "pace";
  const warning = en[pace ? "legend.warningPace" : "legend.warning"];
  const low = en[pace ? "legend.lowPace" : "legend.low"];
  return ui.row({ w: "full", wrap: true, gap: 8 }, [
    ui.text("● " + en["legend.good"], { ...body, size: 10.5, color: ink(settings, "good") }),
    ui.text("▲ " + warning.replace("{{limit}}", limit(colors.warningBelow)), {
      ...body,
      size: 10.5,
      color: ink(settings, "warning"),
    }),
    ui.text("■ " + low.replace("{{limit}}", limit(colors.lowBelow)), {
      ...body,
      size: 10.5,
      color: ink(settings, "low"),
    }),
    ...(display.evenUse && settings.layout.bar !== "none"
      ? [
          ui.text("┃ " + en["legend.evenUse"], {
            ...body,
            size: 10.5,
            color: ink(settings, "label"),
          }),
        ]
      : []),
  ]);
}

/** One provider's group inside the shared limits card: name row, then its quota rows. */
function group(
  card: LimitCard,
  settings: SurfaceSettings,
  inner: number,
  i18n: RuneServices["I18n"],
) {
  const heading = [
    ui.text(card.name, { size: 13, weight: "semibold", color: ink(settings, "provider") }),
  ];
  if (card.account)
    heading.push(
      ui.row({ px: 7, py: 1, radius: 10, fill: "surface-2", maxW: inner, help: card.account }, [
        ui.text(card.account, {
          size: 11,
          truncate: true,
          noWrap: true,
          shrink: true,
          color: ink(settings, "account"),
        }),
      ]),
    );
  if (card.checked) heading.push(ui.text(card.checked, { size: 11.5, color: "text-weak" }));
  if (card.current)
    heading.push(
      ui.row({ px: 7, py: 1, radius: 10, fill: "status-info-bg", help: en["limits.current"] }, [
        ui.text("当前", { size: 11, weight: "medium", color: "text-interactive" }),
      ]),
    );
  const nodes: RuneNode[] = [
    ui.row({ w: "full", align: "center", wrap: true, gap: 6 }, heading),
    ...(card.error
      ? [ui.text(card.error, { ...body, wrap: true, color: ink(settings, "error") })]
      : []),
  ];
  // A reserved slot keeps the provider's place until it reports data; one muted line only.
  if (card.placeholder) {
    nodes.push(ui.text(en["limits.reserved"], { size: 11.5, color: "text-weak" }));
    return nodes;
  }
  const sizes = grid(card.rows, inner, true);
  for (const row of card.rows) {
    const when =
      row.resetsAtMs !== undefined && row.reset
        ? en["limits.resetsIn"].replace("{{time}}", row.reset) +
          " · " +
          i18n.Date(row.resetsAtMs, "monthDayTime")
        : undefined;
    nodes.push(quotaRow(settings, row, sizes, when));
  }
  return nodes;
}

export function limits(
  screen: Screen,
  width: number,
  i18n: RuneServices["I18n"],
  provider?: string,
) {
  const { snapshot, settings } = screen;
  const content: RuneNode[] = [];
  if (screen.message)
    content.push(
      ui.text(screen.message, {
        color: screen.state === "error" ? ink(settings, "error") : "text-weak",
      }),
    );
  if (snapshot) {
    const display = displayOf(snapshot, undefined);
    const cards = limitCards(snapshot, display, Date.now(), provider);
    if (!cards.length) content.push(ui.text(en["limits.none"], { color: "text-weak" }));
    else {
      // One shared card: the session's token strip, then each provider group, then the
      // color legend — all inside the same frame so nothing floats between cards.
      const inner = width - 32 - 2 * raised.pad - 2;
      const rule = () => ui.box({ w: "full", h: 1, fill: "border-weak" });
      const body: RuneNode[] = [];
      const totals = sessionStrip(snapshot, display.words);
      if (totals) {
        body.push(
          ui.row({ w: "full", wrap: true, gap: 10, align: "center" }, [
            ui.text(en[totals.tree ? "limits.sessionTree" : "limits.session"], {
              ...body,
              color: "text-weak",
            }),
            ...(["input", "cached", "output"] as const).map((key) =>
              ui.text(en[`limits.${key}`] + " " + totals[key], { ...body, weight: "medium" }),
            ),
          ]),
        );
        body.push(rule());
      }
      for (const card of cards) {
        if (body.length) body.push(rule());
        body.push(...group(card, settings, inner, i18n));
      }
      if (cards.length) {
        body.push(rule());
        body.push(legend(display, settings));
      }
      content.push(ui.col({ ...raised, w: "full", gap: 8, shrink: true, minW: 0 }, body));
    }
  }
  return content;
}
