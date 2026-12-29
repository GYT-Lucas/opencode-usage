import { ROLE_THEME } from "../settings/display.js";
import { barLevel, sessionTokensText, shownEvenLeft, shownPercent } from "../view/format.js";
import { errorWords, retainedStatusBalance, rowFacts } from "../view/row-facts.js";
import {
  compactName,
  isCurrentGroup,
  pickRow,
  statusGroups,
  visibleGroups,
  windowFor,
} from "../view/select.js";
import { lineText, lowCacheLine } from "../view/text.js";
/**
 * Where a row's bar fills to and where its even-use mark sits, in percent of the bar's width:
 * the share the words show, as `barSegments` draws the TUI's bars. With `words.percent` "used"
 * both read from the left by the share used; the mark is undefined when the row has none.
 */
export function barPositions(words, row) {
  const fill = shownPercent(words, row.percent ?? 0);
  if (row.evenLeft === undefined) return { fill };
  return { fill, even: shownEvenLeft(words, row.evenLeft) };
}
/** The longest low-cache line: the model's name is cut to fit it. */
const LOW_CACHE_WIDTH = 48;
/** How the always-on surfaces show rows, as `view/text.ts` shows them in the TUI. */
function alwaysOnPlace(settings, nowMs, percent, pace) {
  return {
    words: settings.words,
    nowMs,
    names: "words",
    percent,
    codexCredits: "compact",
    evenUse: settings.layout.evenUse,
    pace,
  };
}
function surfaceRow(settings, facts) {
  if (facts.percent === undefined) return facts;
  return { ...facts, level: barLevel(settings.colors, facts.percent, facts.paceLevel) };
}
function surfaceGroup(groups, group, nowMs) {
  const error = errorWords(group, nowMs);
  const accounts = new Set(
    groups.filter((other) => other.providerId === group.providerId).map((other) => other.account),
  ).size;
  return {
    id: group.id,
    providerId: group.providerId,
    name: group.name,
    title: accounts > 1 ? group.title : compactName(group),
    ...(group.account === undefined ? {} : { account: group.account }),
    ...(error === undefined ? {} : { error }),
    unchecked: group.unchecked,
  };
}
/** The open Quota panel: the sidebar's providers and rows, then the session's tokens. */
export function panelView(snapshot, settings, nowMs) {
  const place = alwaysOnPlace(
    settings,
    nowMs,
    "number",
    settings.sidebar.runsOut ? "runsOut" : undefined,
  );
  const shown = visibleGroups(snapshot, settings, "sidebar", settings.words, {
    format: settings.sidebar.resetCredits,
    separator: settings.layout.separator,
    nowMs,
  });
  const groups = shown.map((group) => ({
    ...surfaceGroup(shown, group, nowMs),
    rows: group.rows.map((item) => surfaceRow(settings, rowFacts(item, group, place))),
  }));
  const tokens = settings.sidebar.sessionTokens ? snapshot.sessionTokens : undefined;
  if (!tokens) return { groups };
  const lowCache = lowCacheLine(tokens.models ?? [], LOW_CACHE_WIDTH);
  return {
    groups,
    session: sessionTokensText(tokens),
    ...(lowCache ? { lowCache: lineText(lowCache) } : {}),
  };
}
/**
 * A quota toast's rows as the open panel draws them: the toast's providers and rows, each
 * percent with its word ("65% left", the toast's title has none), then the session's tokens when
 * the toast shows them.
 */
export function toastView(input) {
  const place = alwaysOnPlace(input, input.nowMs, "words", input.runsOut ? "runsOut" : undefined);
  const groups = input.groups.map((group) => ({
    ...surfaceGroup(input.groups, group, input.nowMs),
    rows: group.rows.map((item) => surfaceRow(input, rowFacts(item, group, place))),
  }));
  return input.sessionTokens
    ? { groups, session: sessionTokensText(input.sessionTokens) }
    : { groups };
}
/**
 * The one-row surfaces' providers (`collapsed`: the folded panel and the titlebar pill;
 * `statusLine`: the composer pill), each with the row its window setting picks, its percent as
 * the collapsed sidebar and the status line write it, and "runs out in" when that surface shows
 * it. `place` changes the percent and pace words, as the status line's "one" detail does.
 */
export function pickedGroups(snapshot, settings, surface, nowMs, place = {}) {
  const pace = "pace" in place ? place.pace : settings[surface].runsOut ? "runsOut" : undefined;
  const rowPlace = alwaysOnPlace(settings, nowMs, place.percent ?? "usedWord", pace);
  const shown = visibleGroups(snapshot, settings, surface, settings.words, {
    format: settings[surface === "collapsed" ? "sidebar" : surface].resetCredits,
    separator: settings.layout.separator,
    nowMs,
  });
  const groups = surface === "statusLine" ? statusGroups(shown, settings.statusLine.window) : shown;
  return groups.map((group) => {
    const picked = pickRow(group, windowFor(settings[surface].window, group));
    const base = surfaceGroup(shown, group, nowMs);
    if (!picked) return base;
    const row = surfaceRow(settings, rowFacts(picked, group, rowPlace));
    if (surface === "collapsed") return { ...base, row };
    // The strip reads row.value directly, while the composer uses pickedText.
    const credits = group.rows.find((item) => item.row.id === "openai.reset_credits");
    if (!credits?.row.amount) return { ...base, row };
    const value = `${credits.label} ${credits.row.text}`;
    if (picked === credits) {
      return { ...base, row: { ...row, value }, valueSeparator: settings.layout.separator };
    }
    if (row.percent !== undefined) row.value += settings.layout.separator + value;
    return { ...base, row };
  });
}
/** The folded panel's title counts: providers (one per provider, any accounts) and errors. */
export function providerCounts(groups) {
  const providers = new Set(groups.map((group) => group.providerId)).size;
  const errors = new Set(groups.filter((group) => group.error).map((group) => group.providerId))
    .size;
  return { providers, errors };
}
/**
 * The provider of the session's current model as the composer pill shows it: the first such
 * provider the status line shows, with the row its window setting picks, its percent with its
 * word, and every pace word.
 * Undefined when the snapshot doesn't say which providers serve the model, or none of them shows.
 */
export function currentModelPick(snapshot, settings, nowMs) {
  const current = snapshot.currentModelProviderIds;
  if (!current || current.length === 0) return undefined;
  const place = { percent: "words", pace: "all" };
  return pickedGroups(snapshot, settings, "statusLine", nowMs, place).find((group) =>
    isCurrentGroup(snapshot, group),
  );
}
/**
 * "Claude 30%": a one-row surface's text for a group, with its row's name when `withName`, then
 * its error or `unchecked` when it has no percent, then its pace words in parentheses.
 */
export function pickedText(group, unchecked, withName = false) {
  const { row } = group;
  const name = withName && row?.percent !== undefined ? `${group.title} ${row.name}` : group.title;
  if (!row || row.percent === undefined) {
    const state =
      retainedStatusBalance(row, group.error) ??
      group.error ??
      (group.unchecked ? unchecked : row?.value);
    const separator = group.error || group.unchecked ? " " : (group.valueSeparator ?? " ");
    return state ? name + separator + state : name;
  }
  const pace = row.pace ? ` (${row.pace.words})` : "";
  return `${name} ${row.value}${pace}`;
}
/**
 * When `statusLine.strip` is on, the bottom strip shows on Home if `statusLine.home` is on.
 * In a session it shows when the status line is on and `statusLine.withSidePanel` lets it show
 * next to the Quota tab, or the tab is not on screen. The TUI's `statusLine.withSidebar` does not
 * apply here.
 */
export function statusStripShows(settings, where) {
  if (!settings.statusLine.strip) return false;
  if (where.home) return settings.statusLine.home;
  if (!settings.statusLine.show) return false;
  return settings.statusLine.withSidePanel || !(where.panelOnScreen && settings.sidebar.show);
}
/** The pill above the message box shows: the status line is on and `statusLine.composerPill` is. */
export function composerPillShows(settings) {
  return settings.statusLine.show && settings.statusLine.composerPill;
}
export const STRIP_DETAILS = ["full", "bar", "reset", "numbers"];
/**
 * The bottom strip's providers for its room in pixels, as `statusLayout` lays out the TUI's
 * status line in columns: the most detail that fits every provider ("numbers" when none does),
 * or the detail the setting fixes, then the providers that fit from `start`, keeping room for
 * the "‹" and "+N ›" buttons. The first of them always shows, cut at the strip's edge. Before
 * the strip has measured anything (`room` 0), every provider shows in full.
 */
export function stripLayout(input) {
  const total = input.widths.full.length;
  const room = input.room > 0 ? input.room : Number.POSITIVE_INFINITY;
  const sum = (detail) =>
    input.widths[detail].reduce((all, width) => all + width, 0) +
    Math.max(0, total - 1) * input.separator;
  const detail =
    input.detail !== "auto"
      ? input.detail
      : (STRIP_DETAILS.find((candidate) => sum(candidate) <= room) ?? "numbers");
  if (total === 0) return { detail, start: 0, count: 0, hiddenAfter: 0 };
  const start = Math.max(0, Math.min(input.start, total - 1));
  let used = start > 0 ? input.previous : 0;
  let count = 0;
  for (let index = start; index < total; index++) {
    const width = (input.widths[detail][index] ?? 0) + (count > 0 ? input.separator : 0);
    const marker = index < total - 1 ? input.next : 0;
    if (used + width + marker > room) break;
    count++;
    used += width;
  }
  count = Math.max(1, count);
  return { detail, start, count, hiddenAfter: total - start - count };
}
/** The composer pill's tone for a row's level. */
export function levelTone(level) {
  if (level === "good") return "success";
  if (level === "warning") return "warning";
  return level === "low" ? "danger" : undefined;
}
/** A group's tone: "danger" when its check failed, else its row's level. */
export function groupTone(group) {
  return group.error !== undefined ? "danger" : levelTone(group.row?.level);
}
const HEX = /^#[0-9a-f]{6}$/iu;
/** Resolve fixed colors and bar aliases before the host maps a name to its theme. */
export function surfaceColor(settings, role, percent = 100, paceLevel) {
  const choice = role === "bar" ? "bar" : (settings.colors[role] ?? ROLE_THEME[role]);
  if (choice === "bar") {
    const level = barLevel(settings.colors, percent, paceLevel);
    const fixed = settings.colors[level];
    return !fixed || fixed === "bar" || (fixed.startsWith("#") && !HEX.test(fixed))
      ? ROLE_THEME[level]
      : fixed;
  }
  return choice.startsWith("#") && !HEX.test(choice) ? "text" : choice;
}
function css(color) {
  return color.startsWith("#") ? color : `var(--oq-n-${color})`;
}
/** The bar color for a percent left, by the row's pace when the bar colors follow pace. */
export function levelCss(settings, percent, paceLevel) {
  return css(surfaceColor(settings, "bar", percent, paceLevel));
}
/** A role's color. A role set to "bar" takes the level color of the row's percent. */
export function roleCss(settings, role, percent = 100, paceLevel) {
  return css(surfaceColor(settings, role, percent, paceLevel));
}
//# sourceMappingURL=surfaces-model.js.map
