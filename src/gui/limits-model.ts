/**
 * What the usage window's Limits view shows, from the quota snapshot: one card per provider
 * account with its rows, its error, how long ago it was checked and the "serves the current
 * model" mark; the session's tokens; and when the providers were last checked. Pure.
 *
 * Providers and rows come from `visibleGroups` with the sidebar's order and your row names, as
 * the TUI's Limits tab picks them, but with `words.detail` and `words.onlyCurrentModel` as set.
 * Each row's words come from `rowFacts` with full names, the reset words, the even-use mark when
 * `layout.evenUse` is on, and every pace word; its bar level from `barLevel`.
 */
import type { QuotaSnapshot, Words } from "../core/types.js";
import { settingsFromValues } from "../settings/display.js";
import {
  barLevel,
  checkedAgoText,
  DEFAULT_WORDS,
  formatTokens,
  amountText,
  localExpiry,
  type Level,
} from "../view/format.js";
import { errorWords, type Place, type RowFacts, rowFacts } from "../view/row-facts.js";
import {
  type RowSettings,
  type SurfaceRows,
  isCurrentGroup,
  visibleGroups,
} from "../view/select.js";

/** The settings the usage window reads, from the snapshot's settings, else their defaults. */
export type GuiDisplay = {
  words: Words;
  colors: { levelBy: "left" | "pace"; warningBelow: number; lowBelow: number };
  evenUse: boolean;
  rows: RowSettings;
};

export type LimitRow = RowFacts & {
  /** The bar's level; undefined for a row without a percent. */
  level?: Level;
  /** When it resets, for a row with a percent and a reset time. */
  resetsAtMs?: number;
  /** Extra context line for a row with a known total, e.g. a week's credits and daily share. */
  note?: string;
};

export type LimitCard = {
  id: string;
  providerId: string;
  name: string;
  account?: string;
  /** Why the provider's last check failed. */
  error?: string;
  /** "checked 4 min ago": how old its rows are; undefined before its first good check. */
  checked?: string;
  /** The provider serves the session's current model; false when the snapshot doesn't say. */
  current: boolean;
  rows: LimitRow[];
  /** A reserved slot for a provider not connected yet; it renders one muted line. */
  placeholder?: boolean;
};

export type SessionStrip = {
  /** True when the counts include the session's subagents (`words.sessionTokens` "tree"). */
  tree: boolean;
  input: string;
  cached: string;
  output: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Integer credits to a compact "14万"-style figure; below a 万 it stays a plain number. */
function wan(credits: number): string {
  const rounded = Math.round(credits);
  if (rounded < 10_000) return String(rounded);
  const w = Math.round((rounded / 10_000) * 10) / 10;
  return (Number.isInteger(w) ? String(w) : w.toFixed(1)) + "万";
}

/** The settings the window reads: the snapshot's words and settings values, else the defaults. */
export function displayOf(
  snapshot: QuotaSnapshot | undefined,
  preview?: ReturnType<typeof settingsFromValues>,
): GuiDisplay {
  const settings = preview ?? settingsFromValues(snapshot?.settings?.values ?? {});
  const { levelBy, warningBelow, lowBelow } = settings.colors;
  const { hidden, providerOrder, rowOrder, names } = settings.sidebar;
  const empty: SurfaceRows = { hidden: [], providerOrder: [], rowOrder: {} };
  return {
    words: preview?.words ?? snapshot?.words ?? DEFAULT_WORDS,
    colors: {
      levelBy,
      // "Getting low" is never below "almost out", as the server keeps it.
      warningBelow: Math.max(lowBelow, warningBelow),
      lowBelow,
    },
    evenUse: settings.layout.evenUse,
    rows: {
      sidebar: { hidden, providerOrder, rowOrder, names },
      collapsed: empty,
      statusLine: empty,
      toast: empty,
    },
  };
}

/**
 * The cards of the Limits view, in the sidebar's order; with `providerId`, that provider's only.
 * Nothing the sidebar hides is left out here: the window shows every provider and row.
 */
/** Providers kept visible as reserved slots until they report data (OpenCode Go is planned). */
const RESERVED_PROVIDERS = [{ providerId: "opencode-go", name: "OpenCode Go" }] as const;

/** The cards of the Limits view, in the sidebar's order; with `providerId`, that provider's only.
 *  Reserved providers missing from the snapshot join the end so their slot stays visible. */
export function limitCards(
  snapshot: QuotaSnapshot,
  display: GuiDisplay,
  nowMs: number,
  providerId?: string,
): LimitCard[] {
  const { words } = display;
  const rows: RowSettings = {
    ...display.rows,
    sidebar: { ...display.rows.sidebar, hidden: [], showPlan: true },
  };
  const place: Place = {
    words,
    nowMs,
    names: "label",
    percent: "words",
    // "resets in" takes a time: the "percent" style's time share would read as one.
    ...(words.reset === "percent" ? { times: "short" as const } : {}),
    evenUse: display.evenUse,
    pace: "all",
  };
  const cards: LimitCard[] = visibleGroups(snapshot, rows, "sidebar", words)
    .filter((group) => providerId === undefined || group.providerId === providerId)
    .map((group) => {
      const error = errorWords(group, nowMs);
      const okAtMs = snapshot.providers.find(
        (provider) => provider.providerId === group.providerId,
      )?.okAtMs;
      const checked = checkedAgoText(okAtMs, nowMs);
      return {
        id: group.id,
        providerId: group.providerId,
        name: group.name,
        ...(group.account === undefined ? {} : { account: group.account }),
        ...(error === undefined ? {} : { error }),
        ...(checked === undefined ? {} : { checked }),
        current: isCurrentGroup(snapshot, group),
        rows: group.rows.flatMap((item) => {
          const facts = rowFacts(item, group, place);
          if (
            facts.percent === undefined &&
            item.row.resetCreditExpiries?.length &&
            item.row.amount
          ) {
            return [
              { ...facts, value: amountText(item.row.amount) },
              ...item.row.resetCreditExpiries.map((iso, index) => ({
                id: `${item.row.id}.expiry.${index}`,
                name: "Expires",
                value: localExpiry(iso),
                reset: "",
                shortReset: "",
              })),
            ];
          }
          if (facts.percent === undefined) return facts;
          const resetsAtMs = Date.parse(item.row.resetsAt ?? "");
          // With a known total, the remaining column reads "left / total".
          const limitAmount = item.row.limit;
          const remainingText =
            limitAmount && facts.remaining !== undefined
              ? `${facts.remaining} / ${amountText(limitAmount).replace(/\.00$/u, "")}`
              : facts.remaining;
          // A 7-day window with numbers annotates its total, the day share and what was used.
          let note: string | undefined;
          const total = limitAmount ? Number(limitAmount.decimal) : NaN;
          const left = item.row.remaining ? Number(item.row.remaining.decimal) : NaN;
          if (item.row.window === "week" && Number.isFinite(total) && total > 0) {
            const used = Number.isFinite(left) ? Math.max(0, Math.round(total - left)) : undefined;
            note =
              `额度 ${wan(total)}/周 · 日均 ${wan(total / 7)}/天` +
              (used !== undefined ? ` · 已用 ${wan(used)}` : "");
          }
          return {
            ...facts,
            ...(remainingText === facts.remaining ? {} : { remaining: remainingText }),
            level: barLevel(display.colors, facts.percent, facts.paceLevel),
            ...(Number.isFinite(resetsAtMs) ? { resetsAtMs } : {}),
            ...(note ? { note } : {}),
          };
        }),
      };
    });
  for (const reserved of RESERVED_PROVIDERS) {
    const picked = providerId === undefined || providerId === reserved.providerId;
    if (picked && !cards.some((card) => card.providerId === reserved.providerId))
      cards.push({
        id: reserved.providerId + ".reserved",
        providerId: reserved.providerId,
        name: reserved.name,
        current: false,
        placeholder: true,
        rows: [],
      });
  }
  return cards;
}

/**
 * How a row writes when it resets: weekday and time ("Mon 03:00"), with the month and day too
 * when the reset is more than 6 days away, so it can't read as the coming week.
 */
export function resetAtFormat(resetsAtMs: number, nowMs: number): Intl.DateTimeFormatOptions {
  const time = { weekday: "short", hour: "2-digit", minute: "2-digit" } as const;
  return resetsAtMs - nowMs > 6 * DAY_MS ? { ...time, month: "short", day: "numeric" } : time;
}

/** The providers the Limits view can filter by, in the snapshot's order: [id, name]. */
export function limitProviders(snapshot: QuotaSnapshot): Array<[string, string]> {
  return snapshot.providers.map((provider) => [provider.providerId, provider.label]);
}

/** The session's tokens, when the snapshot has them (it does for a watched session). */
export function sessionStrip(snapshot: QuotaSnapshot, words: Words): SessionStrip | undefined {
  const tokens = snapshot.sessionTokens;
  if (!tokens) return undefined;
  return {
    tree: words.sessionTokens === "tree",
    input: formatTokens(tokens.input),
    cached: formatTokens(tokens.cachedInput),
    output: formatTokens(tokens.output),
  };
}
