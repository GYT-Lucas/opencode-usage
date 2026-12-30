import { en } from "../gui/i18n.js";
import { barPositions, type PickedGroup, type SurfaceRow } from "../gui/surfaces-model.js";
import type { SurfaceSettings } from "../settings/display.js";
import { columnsOf } from "../view/columns.js";
import { percentText, roundedBar } from "../view/format.js";
import { joinsPercent } from "../view/row-facts.js";
import type { RuneNode } from "./host-types.js";
import { body, ink, ui } from "./theme.js";

// Rune has no intrinsic text measurement API. Budget tabular digits in points,
// allowing extra room for wide glyphs and less for spaces and punctuation.
export const COLUMN = 8;
export function points(text: string) {
  let width = columnsOf(text) * COLUMN;
  for (const char of text) {
    if (" .:il,|".includes(char)) width -= 4;
    if ("WMmw%".includes(char)) width += 4;
  }
  return Math.max(0, width);
}

export function details(group: PickedGroup) {
  const { name, account, row, error } = group;
  return [name, account, row?.name, row?.value, row?.reset, row?.pace?.words, error]
    .filter(Boolean)
    .join(" · ");
}

export function trackWidth(settings: SurfaceSettings, room: number) {
  const cap = settings.layout.barWidth;
  return cap === "fill" ? room : Math.min(room, cap * COLUMN);
}

export function track(
  settings: SurfaceSettings,
  row: SurfaceRow,
  room: number,
  large = false,
  extras: RuneNode[] = [],
) {
  const w = trackWidth(settings, room);
  const shape = settings.layout.bar;
  if (w < 4 || row.percent === undefined || shape === "none") return null;
  const { fill, even } = barPositions(settings.words, row);
  const h = shape === "line" ? 2 : large ? 8 : 6;
  const color = ink(settings, "bar", row);
  const empty = ink(settings, "empty", row);
  const layers: RuneNode[] = [];
  const segmented = shape === "squares" || shape === "dots";
  const radius = roundedBar(shape) ? h / 2 : 1;
  if (segmented) {
    const size = Math.min(w, h);
    const count = Math.floor((w + 2) / (size + 2));
    const filled = Math.round((count * fill) / 100);
    const step = count > 1 ? (w - size) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      layers.push(
        ui.box({
          w: size,
          h: size,
          radius: shape === "dots" ? size / 2 : 1,
          pin: { left: count === 1 ? (w - size) / 2 : i * step, top: (h - size) / 2 },
          fill: i < filled ? color : empty,
        }),
      );
    }
  } else {
    const filled = Math.round((w * fill) / 100);
    if (filled)
      layers.push(
        ui.box({
          w: filled,
          h,
          radius,
          pin: { left: 0, top: 0 },
          fill: color,
          opacity: shape === "shades" || shape === "rounded-shades" ? 0.65 : 1,
        }),
      );
  }
  const markerHeight = large ? 14 : 10;
  if (even !== undefined)
    layers.push(
      ui.box({
        w: 2,
        h: markerHeight,
        radius: 1,
        pin: {
          left: Math.max(1, Math.min(w - 3, Math.round((w * even) / 100) - 1)),
          top: (h - markerHeight) / 2,
        },
        fill: ink(settings, "label", row),
        ...(large ? { outline: "surface-1", outlineWidth: 1 } : {}),
      }),
    );
  return ui.box(segmented ? { w, h } : { w, h, radius, fill: empty }, [...layers, ...extras]);
}

const GAP = 6;

/** One grid for a whole panel or card. Headings and second lines never enter the measurement. */
export function grid(rows: SurfaceRow[], width: number, large = false) {
  let label = 0;
  let value = 0;
  let reset = 0;
  let remaining = 0;
  for (const row of rows) {
    label = Math.max(label, points(row.name));
    if (row.percent === undefined) continue;
    value = Math.max(value, points(row.value));
    if (!large) reset = Math.max(reset, points(row.reset));
    // Large cards append the exact credits left ("98% · 27,332"); compact places skip it.
    if (large && row.remaining) remaining = Math.max(remaining, points("· " + row.remaining));
  }
  const gaps = 2 + (reset ? 1 : 0) + (remaining ? 1 : 0);
  const rest = width - value - reset - remaining - gaps * GAP;
  label = Math.max(0, Math.min(label, Math.floor(width * 0.4), rest - 30));
  return { label, value, reset, remaining, room: Math.max(0, rest - label), large };
}

/** The tinted background that matches a level color; themed text colors have -bg twins. */
function pillBg(color: ReturnType<typeof ink>): string {
  return (
    (typeof color === "string" &&
      {
        "status-success": "status-success-bg",
        "status-warning": "status-warning-bg",
        "status-danger-strong": "status-danger-bg",
        "status-info": "status-info-bg",
      }[color]) ||
    "surface-2"
  );
}

/** The single-line grid: label, credits and reset are columns; the bar takes what is left. */
export function lineGrid(rows: SurfaceRow[], width: number) {
  let label = 0;
  let remaining = 0;
  let reset = 0;
  for (const row of rows) {
    label = Math.max(label, points(row.name));
    if (row.percent === undefined) continue;
    if (row.remaining) remaining = Math.max(remaining, points("剩余 " + row.remaining));
    if (row.reset) reset = Math.max(reset, points(row.reset));
  }
  const gaps = 1 + (remaining ? 1 : 0) + (reset ? 1 : 0);
  const rest = width - remaining - reset - gaps * GAP;
  label = Math.max(0, Math.min(label, Math.floor(width * 0.3), rest - 30));
  const room = Math.max(0, rest - label);
  return { label, remaining, reset, room };
}

/** The badge riding the track at the fill edge, like a slider thumb. */
function thumb(
  settings: SurfaceSettings,
  percent: number,
  text: string,
  w: number,
  help?: string,
): RuneNode {
  const color = ink(settings, "percent", { percent });
  const pillW = points(text) + 14;
  const at = Math.round((w * barPositions(settings.words, { percent }).fill) / 100);
  const left = Math.max(0, Math.min(w - pillW, at - Math.round(pillW / 2)));
  return ui.box(
    {
      w: pillW,
      h: 20,
      radius: 10,
      fill: pillBg(color),
      pin: { left, top: -7 },
      help: help ?? percentText(settings.words, percent, false),
    },
    [
      ui.row({ w: "full", h: "full", align: "center", px: 7 }, [
        ui.text(text, {
          size: 11,
          weight: "medium",
          w: pillW - 14,
          textAlign: "center",
          noWrap: true,
          tabular: true,
          color,
        }),
      ]),
    ],
  );
}

/** One window on one line: label, then the track with its credits thumb, then reset. */
export function quotaLine(
  settings: SurfaceSettings,
  row: SurfaceRow,
  sizes: ReturnType<typeof lineGrid>,
) {
  const { label, room, remaining, reset } = sizes;
  const fields = [
    ui.text(row.name, {
      ...body,
      w: label,
      truncate: true,
      noWrap: true,
      help: row.name,
      color: ink(settings, "label", row),
    }),
  ];
  if (row.percent === undefined) {
    fields.push(
      ui.text(row.value, {
        ...body,
        grow: 1,
        minW: 0,
        shrink: true,
        truncate: true,
        help: row.value,
        color: ink(settings, "value", row),
      }),
    );
  } else {
    // The percent badge rides the track at the fill edge; the credits live on its hover.
    const percent = percentText(settings.words, row.percent, false);
    const hover = row.remaining ? `剩余 ${row.remaining}` : undefined;
    const w = trackWidth(settings, room);
    const bar = track(
      settings,
      row,
      room,
      false,
      w ? [thumb(settings, row.percent, percent, w, hover)] : [],
    );
    if (bar) {
      fields.push(w === room ? bar : ui.row({ w: room, align: "center" }, [bar]));
    } else {
      // No track to ride (bar style off): the badge stands inline in the leftover room.
      fields.push(
        ui.row({ w: room, align: "center" }, [
          ui.row(
            {
              px: 7,
              py: 1,
              radius: 10,
              fill: pillBg(ink(settings, "percent", row)),
              help: hover,
            },
            [
              ui.text(percent, {
                size: 11,
                weight: "medium",
                noWrap: true,
                tabular: true,
                color: ink(settings, "percent", row),
              }),
            ],
          ),
        ]),
      );
    }
    // The credits stay visible in the line, colored by the row's level.
    if (remaining && row.remaining)
      fields.push(
        ui.text("剩余 " + row.remaining, {
          ...body,
          w: remaining,
          textAlign: "end",
          noWrap: true,
          color: ink(settings, "percent", row),
        }),
      );
    if (reset && row.reset)
      fields.push(
        ui.text(row.reset, {
          ...body,
          w: reset,
          textAlign: "end",
          noWrap: true,
          color: ink(settings, "reset", row),
        }),
      );
  }
  return ui.row({ w: "full", align: "center", gap: GAP, py: 1 }, fields);
}

export type RowPart = "label" | "value" | "bar" | "percent" | "remaining" | "reset" | "runsOut";
export type Decorate = (part: RowPart, node: RuneNode) => RuneNode;

export function quotaRow(
  settings: SurfaceSettings,
  row: SurfaceRow,
  sizes: ReturnType<typeof grid>,
  resetAt?: string,
  decorate: Decorate = (_, node) => node,
) {
  const { label, room, value, reset, large } = sizes;
  const fields = [
    decorate(
      "label",
      ui.text(row.name, {
        ...body,
        w: label,
        truncate: true,
        noWrap: true,
        help: row.name,
        color: ink(settings, "label", row),
      }),
    ),
  ];
  if (row.percent === undefined) {
    fields.push(
      decorate(
        "value",
        ui.text(row.value, {
          ...body,
          grow: 1,
          minW: 0,
          shrink: true,
          truncate: true,
          help: row.value,
          color: ink(settings, "value", row),
        }),
      ),
    );
  } else {
    const bar = track(settings, row, room, large);
    fields.push(
      decorate(
        "bar",
        bar && trackWidth(settings, room) === room
          ? bar
          : ui.row({ w: room, align: "center" }, bar ? [bar] : []),
      ),
    );
    const number = decorate(
      "percent",
      ui.text(row.value, {
        ...body,
        w: value,
        textAlign: "end",
        noWrap: true,
        color: ink(settings, "percent", row),
      }),
    );
    fields.push(number);
    if (sizes.remaining && row.remaining)
      fields.push(
        decorate(
          "remaining",
          ui.text("· " + row.remaining, {
            ...body,
            w: sizes.remaining,
            textAlign: "end",
            noWrap: true,
            color: ink(settings, "value", row),
          }),
        ),
      );
    if (reset) {
      const joined = joinsPercent(row.reset);
      const time = decorate(
        "reset",
        ui.text(row.reset, {
          ...body,
          w: reset + (joined ? GAP : 0),
          textAlign: settings.words.reset === "percent" ? "start" : "end",
          noWrap: true,
          color: ink(settings, "reset", row),
        }),
      );
      if (joined) fields[fields.length - 1] = ui.row({ gap: 0 }, [number, time]);
      else fields.push(time);
    }
  }
  const line = ui.row({ w: "full", align: "center", gap: GAP, py: 2 }, fields);
  const below: RuneNode[] = [];
  if (large && row.percent !== undefined) {
    below.push(
      ui.text(resetAt ?? en["limits.noReset"], {
        size: 11.5,
        tabular: true,
        color: ink(settings, "reset", row),
      }),
    );
  }
  if (row.pace)
    below.push(
      decorate(
        "runsOut",
        ui.text(row.pace.words, {
          size: 11.5,
          color: ink(settings, row.pace.fast ? "warning" : "reset", row),
        }),
      ),
    );
  return below.length
    ? ui.col({ w: "full" }, [
        line,
        ui.row({ pl: label + GAP, w: "full", gap: 6, wrap: true, justify: "between" }, below),
      ])
    : line;
}
