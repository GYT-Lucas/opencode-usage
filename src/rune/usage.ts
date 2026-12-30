import type { UsageByType, UsageReport } from "../core/usage.js";
import { t } from "../gui/i18n.js";
import {
  breakdownRows,
  chartMax,
  modelDetail,
  niceMax,
  typeShares,
  usageView,
  type ChartData,
  type UsageBreakdown,
  type UsageMode,
} from "../gui/usage-model.js";
import {
  formatCount,
  formatShare,
  formatTokens,
  formatUsd,
  LOW_CACHE_MARK,
} from "../view/format.js";
import type { RuneNode } from "./host-types.js";
import { body, ui } from "./theme.js";

export type Detail = { state: "summary"; by: UsageBreakdown } | { state: "model"; key: string };
type ReportProps = {
  report: UsageReport;
  mode: UsageMode;
  provider?: string;
  width: number;
  day?: string;
  detail: Detail;
  selectDay(day: string): void;
  show(detail: Detail): void;
};
const colors = ["#5489ed", "#36b89a", "#eea640", "#ad81eb", "#eb728a", "#8196aa"];
const series = (index: number) => ui.hex(colors[index]);
const muted = { ...body, color: "text-weak" };
const amount = (mode: UsageMode) => (mode === "cost" ? formatUsd : formatTokens);
/** Shared card look: every card in the dialog keeps the same border, radius and padding. */
export const card = {
  w: "full",
  borderWidth: 1,
  border: "border-weak",
  radius: 12,
  fill: "surface-1",
  pad: 12,
  gap: 10,
} as const;

const dot = (accent: number) => ui.box({ w: 8, h: 8, radius: 4, fill: series(accent) });
export const cardTitle = (accent: number, text: string) => [
  dot(accent),
  ui.text(text, { size: 13, weight: "semibold" }),
];
/** A titled card: accent dot, title, optional top-right note, then the body. */
function cardShell(title: RuneNode[], note: RuneNode | undefined, body: RuneNode[]) {
  return ui.col(card, [
    ui.row({ w: "full", align: "center", gap: 7, wrap: true }, [
      ...title,
      ui.box({ grow: 1 }),
      ...(note ? [note] : []),
    ]),
    ...body,
  ]);
}

/** Big numbers over small labels, chunked into fixed rows so narrow widths can't overlap. */
function figures(items: [string, string][], perRow?: number) {
  const rule = () =>
    ui.divider?.({ vertical: true }) ?? ui.box({ w: 1, h: 26, fill: "border-weak" });
  const row = (cells: [string, string][]) => {
    const nodes: RuneNode[] = [];
    for (const [label, text] of cells) {
      if (nodes.length) nodes.push(rule());
      nodes.push(
        ui.col({ grow: 1, gap: 2 }, [
          ui.text(text, { size: 18, weight: "semibold", tabular: true }),
          ui.text(label, { ...muted, size: 11.5 }),
        ]),
      );
    }
    return ui.row({ w: "full", gap: 14, align: "center" }, nodes);
  };
  const chunk = perRow ?? (items.length <= 4 ? items.length : 6);
  const rows: RuneNode[] = [];
  for (let index = 0; index < items.length; index += chunk)
    rows.push(row(items.slice(index, index + chunk)));
  return rows.length > 1 ? ui.col({ w: "full", gap: 12 }, rows) : (rows[0] as RuneNode);
}

function shares(width: number, parts: { color: number; share: number; label: string }[]) {
  const filled = parts.filter((p) => p.share > 0);
  return ui.col({ w: "full", gap: 7 }, [
    ...(filled.length
      ? [
          ui.row(
            { w: width, h: 8, radius: 4, clip: true, fill: "surface-2" },
            filled.map((part) =>
              ui.box({ fill: series(part.color), h: 8, w: width * part.share, help: part.label }),
            ),
          ),
        ]
      : []),
    ui.row(
      { wrap: true, gap: 12 },
      parts.map((part) =>
        ui.row({ gap: 5, align: "center", shrink: true, minW: 0 }, [
          ui.box({ w: 9, h: 9, radius: 3, fill: series(part.color) }),
          ui.text(part.label, { ...body, wrap: true, shrink: true, minW: 0 }),
        ]),
      ),
    ),
  ]);
}

function byType(data: UsageByType, mode: UsageMode, width: number) {
  return cardShell(
    cardTitle(1, t(mode === "cost" ? "usage.costByType" : "usage.tokensByType")),
    undefined,
    [
      shares(
        width,
        typeShares(data).map(({ type, value, share }, color) => ({
          color,
          share,
          label:
            t("usage.type." + type) +
            (type === "output" ? "(含推理)" : "") +
            " " +
            amount(mode)(value),
        })),
      ),
    ],
  );
}

const months = "1月 2月 3月 4月 5月 6月 7月 8月 9月 10月 11月 12月".split(" ");
function dateLabel(date: string) {
  return months[Number(date.slice(5, 7)) - 1] + " " + Number(date.slice(8));
}

function dailyCost(value: number) {
  if (value <= 0 || value >= 1) return formatUsd(value);
  const rounded = value.toFixed(4);
  if (rounded === "0.0000") return "<$0.0001";
  return "$" + rounded.replace(/(\.\d{2,}?)0+$/u, "$1");
}

// The axis stays beside the plot. Long histories scroll horizontally at a minimum
// hit width, while short ranges expand to fill the measured dialog.
function daily(chart: ChartData, { day, mode, width, selectDay }: ReportProps) {
  const { dates, series: lines } = chart;
  const title = t(mode === "cost" ? "usage.dailyCost" : "usage.dailyTokens");
  if (dates.length < 2)
    return cardShell(cardTitle(4, title), undefined, [ui.text(t("usage.chartNeedsDays"), muted)]);
  const top = niceMax(chartMax(chart));
  const height = 132;
  const plot = Math.max(50, width - 78);
  const step = Math.max(7, plot / dates.length);
  const contentWidth = step * dates.length;
  const exact = mode === "cost" ? dailyCost : formatCount;
  const ticks = [...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])];
  function description(index: number) {
    const values = lines.map((line) => line.values[index] ?? 0);
    return [
      dates[index],
      ...lines.map((line, i) => line.name + " " + exact(values[i])),
      t("usage.total") + " " + exact(values.reduce((sum, value) => sum + value, 0)),
    ].join(" · ");
  }
  const bars = dates.map((date, index) => {
    const help = description(index);
    const slices: RuneNode[] = [];
    for (const line of lines) {
      const value = line.values[index] ?? 0;
      if (value > 0)
        slices.push(ui.box({ w: "full", h: (value * height) / top, fill: series(line.color) }));
    }
    return ui.col(
      {
        key: "day." + date,
        label: help,
        help,
        w: step - 2,
        h: height,
        justify: "end",
        fill: day === date ? "surface-2" : undefined,
        onPress: () => selectDay(date),
      },
      slices.reverse(),
    );
  });
  const selected = day ? dates.indexOf(day) : -1;
  const total = lines.reduce((sum, line) => sum + line.values.reduce((a, v) => a + v, 0), 0);
  return cardShell(cardTitle(4, title), ui.text(t("usage.total") + " " + exact(total), muted), [
    ui.row({ gap: 6, w: "full", align: "start" }, [
      ui.col(
        { w: 68, h: height, justify: "between" },
        [top, top / 2, 0].map((value) =>
          ui.text(amount(mode)(value), { ...muted, textAlign: "end", size: 11, truncate: true }),
        ),
      ),
      // Rune lays out direct scrollX children horizontally. Scroll both rows as one column.
      ui.col({ key: "plot", w: plot, h: height + 24, scrollX: true, shrink: true, minW: 0 }, [
        ui.col({ key: "plot.inner", w: contentWidth, gap: 4 }, [
          ui.row({ gap: 2, w: contentWidth, h: height }, bars),
          ui.row(
            { w: contentWidth, justify: "between" },
            ticks.map((i) => ui.text(dateLabel(dates[i]), muted)),
          ),
        ]),
      ]),
    ]),
    ...(selected >= 0 ? [ui.text(description(selected), { ...body, wrap: true })] : []),
  ]);
}

function breakdown(props: ReportProps, by: UsageBreakdown, width: number) {
  const { report, provider, mode, show } = props;
  const rows = breakdownRows(report, mode, by, provider).slice(0, 40);
  const choices: UsageBreakdown[] = ["model", "provider", "day"];
  const picker = ui.row(
    { key: "by.picker", gap: 4, wrap: true },
    choices.map((value) =>
      ui.pill({
        key: "by." + value,
        text: t("usage.by." + value),
        pressed: by === value,
        onPress: () => show({ state: "summary", by: value }),
      }),
    ),
  );
  const list = rows.map((row) => {
    const value = mode === "cost" && !row.priced ? "—" : amount(mode)(row.value);
    const other =
      mode === "cost" ? formatTokens(row.tokens) : row.priced ? formatUsd(row.costUsd) : "—";
    const cache = row.cache
      ? " · " +
        t("usage.column.cache") +
        " " +
        row.cache.text +
        (row.cache.low ? " " + LOW_CACHE_MARK : "")
      : "";
    return ui.col(
      {
        key: "breakdown." + row.key,
        label: row.name,
        w: "full",
        gap: 5,
        onPress: by === "model" ? () => show({ state: "model", key: row.key }) : undefined,
      },
      [
        ui.row({ w: "full", gap: 8, wrap: true, justify: "between" }, [
          ui.text(row.name, {
            ...body,
            weight: "medium",
            truncate: true,
            shrink: true,
            minW: 0,
            help: row.name,
          }),
          ui.text(value + " · " + formatShare(row.share), {
            ...body,
            textAlign: "end",
            weight: "semibold",
          }),
        ]),
        ui.row(
          { w: "full", h: 5, fill: "surface-2", radius: 3, clip: true },
          row.share > 0
            ? [ui.box({ w: width * row.share, h: 5, fill: series(row.color ?? 0) })]
            : [],
        ),
        ui.text(other + (mode === "cost" ? " Token" : "") + cache, {
          ...muted,
          w: "full",
          textAlign: "end",
          color: row.cache?.low ? "status-warning" : "text-weak",
        }),
      ],
    );
  });
  return cardShell(cardTitle(2, t("usage.breakdown")), picker, list);
}

/** Two blocks side by side; each keeps its own stack at half the row's width. */
function twoColumns(width: number, left: RuneNode[], right: RuneNode[]) {
  const half = Math.max(220, Math.floor((width - 12) / 2));
  return ui.row({ gap: 12, align: "start", w: "full" }, [
    ui.col({ gap: 8, w: half }, left),
    ui.col({ gap: 10, w: half, minW: 0 }, right),
  ]);
}

export function usage(props: ReportProps): RuneNode[] {
  const { report, mode, detail, provider, width, show } = props;
  const view = usageView(report, mode, provider);
  if (!view.tokens.processed && !view.requests) return [ui.text(t("usage.empty"), muted)];
  const selected =
    detail.state === "model" ? modelDetail(report, mode, detail.key, provider) : undefined;
  if (selected) {
    const { model, cache, perMillionUsd } = selected;
    return [
      cardShell(
        [
          ui.button({
            text: "返回",
            size: "small",
            variant: "ghost",
            onPress: () => show({ state: "summary", by: "model" }),
          }),
          ...cardTitle(0, selected.name),
        ],
        ui.text(selected.providerName + " · " + formatShare(selected.share), muted),
        [
          figures(
            [
              [t("model.cost"), model.priced ? formatUsd(model.costUsd) : t("usage.noPrice")],
              [t("model.tokens"), formatTokens(model.tokens)],
              [t("model.perMillion"), perMillionUsd === undefined ? "—" : formatUsd(perMillionUsd)],
              [
                t("model.cacheHit"),
                (cache?.text ?? "—") + (cache?.low ? " " + LOW_CACHE_MARK : ""),
              ],
            ],
            width < 560 ? 2 : 4,
          ),
        ],
      ),
      daily(selected.chart, props),
      twoColumns(
        width,
        [byType(model.tokensByType, "tokens", width)],
        [byType(model.costByType, "cost", width)],
      ),
    ];
  }
  const { tokens } = view;
  const stats: [string, string][] = [
    [t("usage.requests"), formatCount(view.requests)],
    [t("usage.processedTokens"), formatTokens(tokens.processed)],
    [t("usage.cachedInput"), formatTokens(tokens.cachedInput)],
    [t("usage.uncachedInput"), formatTokens(tokens.uncachedInput)],
    [t("usage.output"), formatTokens(tokens.output)],
  ];
  if (view.cacheSavingsUsd !== undefined)
    stats.push([t("usage.cacheSavings"), formatUsd(view.cacheSavingsUsd)]);
  const overview = cardShell(
    cardTitle(0, t("usage.overview")),
    ui.text(
      t("usage.apiEstimate") +
        " · " +
        t(view.sessions === 1 ? "usage.sessions.one" : "usage.sessions.other", {
          count: view.sessions,
        }),
      muted,
    ),
    [
      // Cost leads; the token total sits beside it so no mode switch is needed.
      ui.row({ gap: 12, align: "start", wrap: true }, [
        ui.text(formatUsd(view.costUsd), { size: 26, tabular: true, weight: "semibold" }),
        ui.text(formatTokens(tokens.processed), { size: 16, tabular: true, weight: "medium" }),
        ui.text(t("usage.processed"), muted),
      ]),
      figures(stats, width < 560 ? 3 : 6),
      shares(
        width - 26,
        view.providers.map((p) => ({
          color: p.color,
          share: p.share,
          label: p.name + " " + formatUsd(p.costUsd) + " · " + formatShare(p.share),
        })),
      ),
      ...(view.unpricedShare > 0
        ? [
            ui.text(t("usage.unpriced", { share: formatShare(view.unpricedShare) }), {
              ...body,
              wrap: true,
              color: "status-warning",
            }),
          ]
        : []),
    ],
  );
  return [
    overview,
    daily(view.chart, props),
    twoColumns(
      width,
      [byType(view.byType, "cost", width)],
      [byType(view.tokensByType, "tokens", width)],
    ),
    breakdown({ ...props, mode: "cost" }, detail.state === "summary" ? detail.by : "model", width),
  ];
}
