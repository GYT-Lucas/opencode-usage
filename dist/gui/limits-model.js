import { settingsFromValues } from "../settings/display.js";
import {
  barLevel,
  checkedAgoText,
  DEFAULT_WORDS,
  formatTokens,
  amountText,
  localExpiry,
} from "../view/format.js";
import { errorWords, rowFacts } from "../view/row-facts.js";
import { isCurrentGroup, visibleGroups } from "../view/select.js";
const DAY_MS = 24 * 60 * 60 * 1000;
/** The settings the window reads: the snapshot's words and settings values, else the defaults. */
export function displayOf(snapshot, preview) {
  const settings = preview ?? settingsFromValues(snapshot?.settings?.values ?? {});
  const { levelBy, warningBelow, lowBelow } = settings.colors;
  const { hidden, providerOrder, rowOrder, names } = settings.sidebar;
  const empty = { hidden: [], providerOrder: [], rowOrder: {} };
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
const RESERVED_PROVIDERS = [{ providerId: "opencode-go", name: "OpenCode Go" }];
/** The cards of the Limits view, in the sidebar's order; with `providerId`, that provider's only.
 *  Reserved providers missing from the snapshot join the end so their slot stays visible. */
export function limitCards(snapshot, display, nowMs, providerId) {
  const { words } = display;
  const rows = {
    ...display.rows,
    sidebar: { ...display.rows.sidebar, hidden: [], showPlan: true },
  };
  const place = {
    words,
    nowMs,
    names: "label",
    percent: "words",
    // "resets in" takes a time: the "percent" style's time share would read as one.
    ...(words.reset === "percent" ? { times: "short" } : {}),
    evenUse: display.evenUse,
    pace: "all",
  };
  const cards = visibleGroups(snapshot, rows, "sidebar", words)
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
          return {
            ...facts,
            level: barLevel(display.colors, facts.percent, facts.paceLevel),
            ...(Number.isFinite(resetsAtMs) ? { resetsAtMs } : {}),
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
export function resetAtFormat(resetsAtMs, nowMs) {
  const time = { weekday: "short", hour: "2-digit", minute: "2-digit" };
  return resetsAtMs - nowMs > 6 * DAY_MS ? { ...time, month: "short", day: "numeric" } : time;
}
/** The providers the Limits view can filter by, in the snapshot's order: [id, name]. */
export function limitProviders(snapshot) {
  return snapshot.providers.map((provider) => [provider.providerId, provider.label]);
}
/** The session's tokens, when the snapshot has them (it does for a watched session). */
export function sessionStrip(snapshot, words) {
  const tokens = snapshot.sessionTokens;
  if (!tokens) return undefined;
  return {
    tree: words.sessionTokens === "tree",
    input: formatTokens(tokens.input),
    cached: formatTokens(tokens.cachedInput),
    output: formatTokens(tokens.output),
  };
}
//# sourceMappingURL=limits-model.js.map
