import { COMPACTION_KIND } from "./constants.js";
/**
 * The payload older versions copied into `events.data`. Both the startup
 * migration and the NDJSON importer use this parser, so the two paths cannot
 * disagree about what a legacy compaction cost.
 */
const KEY_SEPARATOR = "\u0000";
/**
 * A timestamp from an imported row: a finite number or a numeric string.
 * `null`, booleans, empty strings and other junk are not timestamps. The
 * migration has always required a real time before recovering usage; the
 * import must not turn a missing one into the epoch.
 */
export function importTimestamp(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}
/** Key a non-step usage row by session and time, for import deduplication. */
export function usageKey(sessionID, at) {
  if (typeof sessionID !== "string" || sessionID === "") return undefined;
  const time = importTimestamp(at);
  return time === undefined ? undefined : `${sessionID}${KEY_SEPARATOR}${time}`;
}
function numberOrZero(value) {
  const parsed = importTimestamp(value);
  return parsed === undefined ? 0 : Math.max(0, parsed);
}
/**
 * Older exports carried the compaction cost and tokens in `events.data`; the
 * schema no longer has that column. Recover the same fields the old migration
 * read, so a backup made by an older version still imports its totals.
 */
export function legacyCompactionUsage(row) {
  if (row.kind !== COMPACTION_KIND) return undefined;
  if (row.message_id !== undefined && row.message_id !== null && row.message_id !== "")
    return undefined;
  if (typeof row.session_id !== "string" || row.session_id === "") return undefined;
  const at = importTimestamp(row.at);
  if (at === undefined) return undefined;
  let payload = row.data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return undefined;
    }
  }
  if (typeof payload !== "object" || payload === null) return undefined;
  const record = payload;
  const tokens = typeof record.tokens === "object" && record.tokens !== null ? record.tokens : {};
  const cache = typeof tokens.cache === "object" && tokens.cache !== null ? tokens.cache : {};
  return {
    sessionID: row.session_id,
    at,
    cost: numberOrZero(record.cost),
    input: Math.floor(numberOrZero(tokens.input)),
    output: Math.floor(numberOrZero(tokens.output)),
    reasoning: Math.floor(numberOrZero(tokens.reasoning)),
    cacheRead: Math.floor(numberOrZero(cache.read)),
    cacheWrite: Math.floor(numberOrZero(cache.write)),
  };
}
//# sourceMappingURL=legacy.js.map
