import type { UsageByType, UsageReport } from "../core/usage.js";
import { t } from "../gui/i18n.js";
import {
  breakdownRows,
  modelDetail,
  typeShares,
  usageView,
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
  /** Right column's third block: the by-type pair, or the per-row breakdown list. */
  slice: "types" | "breakdown";
  detail: Detail;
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
  pad: 9,
  gap: 7,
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
    ui.divider?.({ vertical: true }) ?? ui.box({ w: 1, h: 22, fill: "border-weak" });
  const row = (cells: [string, string][]) => {
    const nodes: RuneNode[] = [];
    for (const [label, text] of cells) {
      if (nodes.length) nodes.push(rule());
      nodes.push(
        ui.col({ grow: 1, gap: 1 }, [
          ui.text(text, { size: 15, weight: "semibold", tabular: true }),
          ui.text(label, { ...muted, size: 11 }),
        ]),
      );
    }
    return ui.row({ w: "full", gap: 10, align: "center" }, nodes);
  };
  const chunk = perRow ?? (items.length <= 4 ? items.length : 6);
  const rows: RuneNode[] = [];
  for (let index = 0; index < items.length; index += chunk)
    rows.push(row(items.slice(index, index + chunk)));
  return rows.length > 1 ? ui.col({ w: "full", gap: 8 }, rows) : (rows[0] as RuneNode);
}

function shares(width: number, parts: { color: number; share: number; label: string }[]) {
  const filled = parts.filter((p) => p.share > 0);
  return ui.col({ w: "full", gap: 5 }, [
    ...(filled.length
      ? [
          ui.row(
            { w: width, h: 6, radius: 3, clip: true, fill: "surface-2" },
            filled.map((part) =>
              ui.box({ fill: series(part.color), h: 6, w: width * part.share, help: part.label }),
            ),
          ),
        ]
      : []),
    ui.row(
      { wrap: true, gap: 10 },
      parts.map((part) =>
        ui.row({ gap: 4, align: "center", shrink: true, minW: 0 }, [
          ui.box({ w: 8, h: 8, radius: 3, fill: series(part.color) }),
          ui.text(part.label, { ...body, wrap: true, shrink: true, minW: 0 }),
        ]),
      ),
    ),
  ]);
}

/** One bar plus its legend for a by-type slice, sized to the card's inner width. */
function byTypeSection(title: string, data: UsageByType, mode: UsageMode, inner: number) {
  return [
    ui.text(title, { size: 12.5, weight: "semibold" }),
    shares(
      inner,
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
  ];
}

/** Cost and token by-type slices share one card: two titled halves with a thin rule. */
function byTypesCard(cost: UsageByType, tokens: UsageByType, width: number) {
  const inner = width - 2 * card.pad;
  const rule =
    ui.divider?.({ w: "full", color: "border-weak" }) ??
    ui.box({ w: "full", h: 1, fill: "border-weak" });
  return ui.col({ ...card, gap: 6 }, [
    ...byTypeSection(t("usage.costByType"), cost, "cost", inner),
    rule,
    ...byTypeSection(t("usage.tokensByType"), tokens, "tokens", inner),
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
  // Mini two-column grid on wide windows, one column when narrow; bars sized per column.
  const inner = width - 2 * card.pad;
  const columns = width >= 640 ? 2 : 1;
  const columnGap = 18;
  const columnWidth = (inner - columnGap * (columns - 1)) / columns;
  const mini = { size: 11, lineHeight: 15 } as const;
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
        grow: 1,
        gap: 2,
        onPress: by === "model" ? () => show({ state: "model", key: row.key }) : undefined,
      },
      [
        ui.row({ w: "full", gap: 8, wrap: true, justify: "between" }, [
          ui.text(row.name, {
            ...body,
            ...mini,
            weight: "medium",
            truncate: true,
            shrink: true,
            minW: 0,
            help: row.name,
          }),
          ui.text(value + " · " + formatShare(row.share), {
            ...body,
            ...mini,
            textAlign: "end",
            weight: "semibold",
          }),
        ]),
        ui.row(
          { w: "full", h: 4, fill: "surface-2", radius: 2, clip: true },
          row.share > 0
            ? [
                ui.box({
                  w: columnWidth * row.share,
                  h: 4,
                  fill: series(row.color ?? 0),
                }),
              ]
            : [],
        ),
        ui.text(other + (mode === "cost" ? " Token" : "") + cache, {
          ...muted,
          size: 10.5,
          lineHeight: 14,
          w: "full",
          textAlign: "end",
          color: row.cache?.low ? "status-warning" : "text-weak",
        }),
      ],
    );
  });
  // Pair rows side by side; the second cell stays empty when the count is odd.
  const grid: RuneNode[] = [];
  for (let index = 0; index < list.length; index += columns) {
    const cells = list.slice(index, index + columns);
    while (cells.length < columns) cells.push(ui.box({ grow: 1 }));
    grid.push(ui.row({ w: "full", gap: columnGap, align: "start" }, cells));
  }
  return cardShell(cardTitle(2, t("usage.breakdown")), picker, [
    ui.col({ w: "full", gap: 6 }, grid),
  ]);
}

export function usage(props: ReportProps): RuneNode[] {
  const { report, mode, detail, provider, width, show, slice } = props;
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
      byTypesCard(model.tokensByType, model.costByType, width),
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
      ui.row({ gap: 8, align: "center", wrap: true }, [
        ui.text(formatUsd(view.costUsd), { size: 20, tabular: true, weight: "semibold" }),
        ui.text(formatTokens(tokens.processed), { size: 14, tabular: true, weight: "medium" }),
        ui.text(t("usage.processed"), muted),
      ]),
      figures(stats, width < 560 ? 3 : 6),
      shares(
        width - 2 * card.pad,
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
  // The third block toggles: the compact by-type pair by default, the row-by-row
  // breakdown behind the window's 明细 switch, so the default view stays scroll-free.
  const third =
    slice === "breakdown"
      ? [
          breakdown(
            { ...props, mode: "cost" },
            detail.state === "summary" ? detail.by : "model",
            width,
          ),
        ]
      : [byTypesCard(view.byType, view.tokensByType, width)];
  return [overview, ...third];
}
