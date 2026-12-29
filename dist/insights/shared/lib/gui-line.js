import { computeTurn, formatCost, formatMoney, formatSessionLine } from "./core.js";
import { lineParts, lineText, toTranscriptTail } from "./line.js";
import { sanitizeLabel } from "./text.js";
export function lineFor(input) {
  // A running turn has no final numbers yet; the badge belongs to finished work.
  if (input.status !== undefined && input.status !== "idle") return undefined;
  return computeTurn(toTranscriptTail(input.messages, 2, input.price), input.session);
}
function badgeMoney(cost, listCost, options) {
  return (
    formatMoney(cost, options.estimates ? listCost : 0, options.labels?.estimate) ?? formatCost(0)
  );
}
/**
 * The header badge for a mounted session. The label is the session's
 * accumulated spend in every state, the same number as the Turns insights
 * session block; the tooltip keeps the finished turn's details while idle.
 * Turning the session field off restores the old per-turn badge (hidden while
 * a turn runs).
 */
export function badgeForSession(input, options) {
  if (options.fields?.cost === false) return undefined;
  if (options.fields?.session !== false) {
    const session = input.totals();
    if (session === undefined) return undefined;
    let stats;
    if (options.fields?.turn !== false && (input.status === undefined || input.status === "idle")) {
      try {
        stats = lineFor({
          messages: input.messages(),
          session,
          status: input.status,
          price: input.price?.(),
        });
      } catch {
        // A transcript that cannot be read must not hide the session total.
        stats = undefined;
      }
    }
    return {
      label: badgeMoney(session.cost, session.listCost, options),
      title: stats === undefined ? sessionTextFor(session, options) : lineTextFor(stats, options),
    };
  }
  // The session field is off: the badge is the turn's spend, so the line has
  // no session segment and the recorded totals are not needed.
  if (input.status !== undefined && input.status !== "idle") return undefined;
  let stats;
  try {
    stats = lineFor({
      messages: input.messages(),
      session: undefined,
      status: input.status,
      price: input.price?.(),
    });
  } catch {
    return undefined;
  }
  if (stats === undefined) return undefined;
  const label = badgeLabel(stats, options);
  if (label === undefined) return undefined;
  return { label, title: lineTextFor(stats, options) };
}
/** The badge's cost-only label, or undefined when the cost field is off. */
export function badgeLabel(stats, options) {
  if (stats === undefined || options.fields?.cost === false) return undefined;
  return badgeMoney(stats.totals.cost, stats.totals.listCost, options);
}
/** The session-only tooltip: the running badge, or the idle fallback. */
export function sessionTextFor(totals, options) {
  return sanitizeLabel(
    formatSessionLine(totals, {
      labels: options.labels,
      fields: options.fields,
      estimates: options.estimates,
    }),
  );
}
export function linePartsFor(stats, options) {
  return lineParts(stats, {
    labels: options.labels,
    fields: options.fields,
    turnTotals: options.turnTotals,
    estimates: options.estimates,
  });
}
export function lineTextFor(stats, options) {
  return lineText(linePartsFor(stats, options));
}
//# sourceMappingURL=gui-line.js.map
