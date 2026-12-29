import { cacheDrop, stepGap, tokensPerSecond } from "../../shared/lib/core.js";
import { MODEL_KEY_SEPARATOR, billedTokens } from "../../shared/lib/usage.js";
export { MODEL_KEY_SEPARATOR, modelKey } from "../../shared/lib/usage.js";
/**
 * Read side of the stats engine: every function takes an open database and
 * returns plain rows for the TUI panel, the report script and the NDJSON
 * exports. Aggregations stay in SQL; comparisons and percentiles that would
 * need window functions or custom SQLite builds are computed in JS.
 */
/**
 * Idle gap above which a cache reuse loss is attributed to provider-side
 * expiry rather than to a mid-session event. Heuristic: the empirical TTL
 * evidence view narrows this down with real observations.
 */
export const DEFAULT_TTL_HINT_MS = 10 * 60 * 1000;
/**
 * What the selection costs: charged money plus the list-price estimate of the
 * steps the host reported as free. Display code marks the estimated part.
 */
export function spend(usage) {
  return usage.cost + usage.listCost;
}
/** True when at least one step in the aggregate is an estimate. */
export function hasEstimate(usage) {
  return usage.listCost > 0;
}
/**
 * The recorded totals of one session: every assistant step plus the host's
 * non-step usage (compaction/title). It is the same aggregate `overview`
 * reports for a session, and feeds the Desktop badge and the Turns insights
 * summary.
 */
export function sessionTotalsOf(db, sessionID) {
  // An empty id is not "all sessions": every caller of this function asks for
  // one session, and the filters treat an empty session id as no filter.
  if (sessionID === "") return emptyUsage();
  const filter = buildWhere(undefined, { sessionID });
  const row = db.query(`SELECT ${USAGE_SELECT} FROM steps ${filter.where}`).get(...filter.params);
  const usage = usageFrom(
    row ?? {
      steps: 0,
      input: 0,
      cached: 0,
      cacheWrite: 0,
      output: 0,
      reasoning: 0,
      cost: 0,
      listCost: 0,
    },
  );
  const other = otherUsage(db, undefined, { sessionID });
  return { ...usage, cost: usage.cost + other.cost };
}
export const EMPTY_OTHER = { entries: 0, cost: 0 };
/** True when the database has the table the non-step usage lives in. */
function hasUsageTable(db) {
  try {
    return (
      db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'usage'").get() !== null
    );
  } catch {
    return false;
  }
}
/**
 * `WHERE` for non-step usage. A model or provider filter cannot be honored:
 * the host usage record carries neither, so including it under a filter would
 * attribute money to a model that did not earn it. A session filter can: the
 * row is the session's.
 */
function otherWhere(range, filters) {
  if (filters?.modelID !== undefined && filters.modelID !== "") return undefined;
  if (filters?.modelKey !== undefined && filters.modelKey !== "") return undefined;
  if (filters?.provider !== undefined && filters.provider !== "") return undefined;
  const span = rangeWhere(range, "at");
  const clauses = span.where === "" ? [] : [span.where.slice("WHERE ".length)];
  const params = [...span.params];
  if (filters?.sessionID !== undefined && filters.sessionID !== "") {
    clauses.push("session_id = ?");
    params.push(filters.sessionID);
  }
  return { where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "", params };
}
/** Non-step usage in the selection. */
export function otherUsage(db, range, filters) {
  const filter = otherWhere(range, filters);
  if (filter === undefined || !hasUsageTable(db)) return { ...EMPTY_OTHER };
  try {
    const row = db
      .query(
        `SELECT COUNT(*) AS entries, COALESCE(SUM(cost), 0) AS cost FROM usage ${filter.where}`,
      )
      .get(...filter.params);
    return { entries: row?.entries ?? 0, cost: row?.cost ?? 0 };
  } catch {
    return { ...EMPTY_OTHER };
  }
}
/** Non-step usage per session, for the session rows. */
export function otherUsageBySession(db, range, filters) {
  const out = new Map();
  const filter = otherWhere(range, filters);
  if (filter === undefined || !hasUsageTable(db)) return out;
  try {
    const rows = db
      .query(`SELECT session_id AS sessionID, COUNT(*) AS entries, COALESCE(SUM(cost), 0) AS cost
           FROM usage ${filter.where}
          GROUP BY session_id`)
      .all(...filter.params);
    for (const row of rows)
      out.set(row.sessionID, { entries: row.entries ?? 0, cost: row.cost ?? 0 });
  } catch {
    // An older database has no usage table: step totals alone are still valid.
  }
  return out;
}
/**
 * Non-step usage as one row per host record, so calendar buckets can fold it
 * into their periods with the same local-time rule the steps use.
 */
export function otherUsageRows(db, range, filters) {
  const filter = otherWhere(range, filters);
  if (filter === undefined || !hasUsageTable(db)) return [];
  const where = filter.where === "" ? "WHERE at IS NOT NULL" : `${filter.where} AND at IS NOT NULL`;
  try {
    return db
      .query(`SELECT session_id AS sessionID, at, cost FROM usage ${where} ORDER BY at`)
      .all(...filter.params);
  } catch {
    return [];
  }
}
export const STEP_TIME = "COALESCE(created_at, recorded_at)";
/**
 * The identity of a model *and* its variant, in SQL: `modelKey` says a variant
 * is a different model to the provider, so a variant never shares a row with
 * its family. The JS twin is `modelKey` below; both have to agree.
 */
/**
 * The identity of a model *and* its variant, in SQL: `modelKey` says a variant
 * is a different model to the provider, so a variant never shares a row with
 * its family. `prefix` qualifies the columns for a query that joins another
 * table. The JS twin is `modelKey` below; both have to agree.
 */
function modelKeySQL(prefix = "") {
  return `COALESCE(${prefix}model_id, '(unknown)') || '${MODEL_KEY_SEPARATOR}' || COALESCE(${prefix}variant, '')`;
}
/** Human label of a model key or a model id and variant. */
export function modelLabel(modelID, variant) {
  return variant === undefined ? modelID : `${modelID} ${variant}`;
}
const USAGE_SELECT = `COUNT(*) AS steps,
       COALESCE(SUM(input_tokens), 0) AS input,
       COALESCE(SUM(cache_read), 0) AS cached,
       COALESCE(SUM(cache_write), 0) AS cacheWrite,
       COALESCE(SUM(output_tokens), 0) AS output,
       COALESCE(SUM(reasoning_tokens), 0) AS reasoning,
       COALESCE(SUM(cost), 0) AS cost,
       COALESCE(SUM(list_cost), 0) AS listCost`;
function usageFrom(row) {
  return {
    steps: row.steps ?? 0,
    input: row.input ?? 0,
    cached: row.cached ?? 0,
    cacheWrite: row.cacheWrite ?? 0,
    output: row.output ?? 0,
    reasoning: row.reasoning ?? 0,
    cost: row.cost ?? 0,
    listCost: row.listCost ?? 0,
  };
}
function rangeWhere(range, column = STEP_TIME) {
  const clauses = [];
  const params = [];
  if (range?.from !== undefined) {
    clauses.push(`${column} >= ?`);
    params.push(range.from);
  }
  if (range?.to !== undefined) {
    clauses.push(`${column} < ?`);
    params.push(range.to);
  }
  return { where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "", params };
}
/**
 * `WHERE` for a range plus the panel filters. Shared with the analysis layer so
 * a filtered view and a drill-down agree on what is in scope. `prefix` qualifies
 * the filter columns; a query that joins another table must pass its `steps`
 * alias (`"st."`), or a column the two tables share is ambiguous.
 */
export function buildWhere(range, filters, column = STEP_TIME, prefix = "") {
  const rangeClause = rangeWhere(range, column);
  const clauses = rangeClause.where === "" ? [] : [rangeClause.where.slice("WHERE ".length)];
  const params = [...rangeClause.params];
  if (filters?.modelID !== undefined && filters.modelID !== "") {
    clauses.push(`${prefix}model_id = ?`);
    params.push(filters.modelID);
  }
  if (filters?.modelKey !== undefined && filters.modelKey !== "") {
    clauses.push(`${modelKeySQL(prefix)} = ?`);
    params.push(filters.modelKey);
  }
  if (filters?.provider !== undefined && filters.provider !== "") {
    clauses.push(`${prefix}provider_id = ?`);
    params.push(filters.provider);
  }
  if (filters?.sessionID !== undefined && filters.sessionID !== "") {
    clauses.push(`${prefix}session_id = ?`);
    params.push(filters.sessionID);
  }
  return { where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "", params };
}
/**
 * Share of the whole prompt that came from the cache. The denominator is what
 * the provider saw: cache reads, fresh input and cache writes.
 */
export function cacheHitRatio(usage) {
  const total = usage.cached + usage.input + usage.cacheWrite;
  return total > 0 ? usage.cached / total : undefined;
}
export function overview(db, range, filters) {
  const steps = buildWhere(range, filters);
  const row = db
    .query(`SELECT ${USAGE_SELECT},
              COUNT(DISTINCT session_id) AS sessions,
              MIN(${STEP_TIME}) AS firstAt,
              MAX(COALESCE(completed_at, ${STEP_TIME})) AS lastAt,
              COALESCE(SUM(CASE WHEN streamed_at > created_at THEN output_tokens + reasoning_tokens ELSE 0 END), 0) AS produced,
              COALESCE(SUM(CASE WHEN streamed_at > created_at THEN streamed_at - created_at ELSE 0 END), 0) AS window,
              COALESCE(SUM(CASE WHEN streamed_at > COALESCE(first_token_at, created_at) THEN output_tokens + reasoning_tokens ELSE 0 END), 0) AS decodeProduced,
              COALESCE(SUM(CASE WHEN streamed_at > COALESCE(first_token_at, created_at)
                                THEN streamed_at - COALESCE(first_token_at, created_at) ELSE 0 END), 0) AS decodeWindow
       FROM steps ${steps.where}`)
    .get(...steps.params);
  const prompts = rangeWhere(range, "created_at");
  const promptClauses = prompts.where === "" ? [] : [prompts.where.slice("WHERE ".length)];
  const promptParams = [...prompts.params];
  // The session block asks for one session: a prompt has no model, so the
  // session filter is the one that can be honored here. Ignoring it counted
  // every prompt in the range, including those of other sessions.
  if (filters?.sessionID !== undefined && filters.sessionID !== "") {
    promptClauses.push("session_id = ?");
    promptParams.push(filters.sessionID);
  }
  const promptWhere = promptClauses.length > 0 ? `WHERE ${promptClauses.join(" AND ")}` : "";
  const promptRow = db
    .query(`SELECT COUNT(*) AS prompts FROM prompts ${promptWhere}`)
    .get(...promptParams);
  // A median needs the values, not an aggregate; the narrow two-column read is
  // still bounded by the range's index. Steps without a first token are left
  // out: they have no TTFT to contribute.
  const ttftFilter = steps.where === "" ? "WHERE" : `${steps.where} AND`;
  const ttftRows = db
    .query(`SELECT MAX(0, first_token_at - created_at) AS ttft
         FROM steps ${ttftFilter} created_at IS NOT NULL AND first_token_at IS NOT NULL`)
    .all(...steps.params);
  const ttft =
    ttftRows.length === 0
      ? undefined
      : percentile(
          ttftRows.map((entry) => entry.ttft),
          50,
        );
  const usage = usageFrom(
    row ?? {
      steps: 0,
      input: 0,
      cached: 0,
      cacheWrite: 0,
      output: 0,
      reasoning: 0,
      cost: 0,
      listCost: 0,
    },
  );
  const other = otherUsage(db, range, filters);
  return {
    ...usage,
    // The host's session cost includes compactions and titles; a total that
    // claims to describe the selection has to include them too. Tokens stay
    // step-based so the cache views keep comparing like with like.
    cost: usage.cost + other.cost,
    sessions: row?.sessions ?? 0,
    prompts: promptRow?.prompts ?? 0,
    otherCost: other.cost,
    firstAt: row?.firstAt ?? undefined,
    lastAt: row?.lastAt ?? undefined,
    cacheHitRatio: cacheHitRatio(usage),
    tps:
      row === null ? undefined : tokensPerSecond(row.decodeProduced ?? 0, 0, row.decodeWindow ?? 0),
    requestTps: row === null ? undefined : tokensPerSecond(row.produced ?? 0, 0, row.window ?? 0),
    ttft,
  };
}
/**
 * Usage per model, each with the providers that served it. This is the view
 * that answers "through which provider is this model actually coming, over the
 * selected period".
 */
export function models(db, range, filters) {
  const filter = buildWhere(range, filters);
  const rows = db
    .query(`SELECT provider_id, model_id, variant,
              ${USAGE_SELECT},
              MIN(${STEP_TIME}) AS first_at,
              MAX(COALESCE(completed_at, recorded_at)) AS last_at
       FROM steps ${filter.where}
       GROUP BY provider_id, model_id, variant
       ORDER BY steps DESC, cached DESC`)
    .all(...filter.params);
  const models = new Map();
  for (const row of rows) {
    const modelID = row.model_id ?? "(unknown)";
    const variant = row.variant ?? undefined;
    const key = `${modelID}#${variant ?? ""}`;
    let model = models.get(key);
    if (!model) {
      model = { modelID, variant, providers: [], totals: emptyUsage() };
      models.set(key, model);
    }
    const usage = usageFrom(row);
    model.providers.push({
      ...usage,
      providerID: row.provider_id ?? "(unknown)",
      firstAt: row.first_at ?? undefined,
      lastAt: row.last_at ?? undefined,
    });
    addUsage(model.totals, usage);
  }
  return [...models.values()].sort((a, b) => billedTokens(b.totals) - billedTokens(a.totals));
}
function emptyUsage() {
  return {
    steps: 0,
    input: 0,
    cached: 0,
    cacheWrite: 0,
    output: 0,
    reasoning: 0,
    cost: 0,
    listCost: 0,
  };
}
function addUsage(target, source) {
  target.steps += source.steps;
  target.input += source.input;
  target.cached += source.cached;
  target.cacheWrite += source.cacheWrite;
  target.output += source.output;
  target.reasoning += source.reasoning;
  target.cost += source.cost;
  target.listCost += source.listCost;
}
/** Usage aggregated into fixed time buckets (for example one hour or day). */
export function timeline(db, range, bucketMs) {
  const filter = rangeWhere(range);
  const rows = db
    .query(`SELECT CAST(${STEP_TIME} / ? AS INTEGER) * ? AS bucket, ${USAGE_SELECT}
       FROM steps ${filter.where}
       GROUP BY bucket
       ORDER BY bucket`)
    .all(bucketMs, bucketMs, ...filter.params);
  return rows.map((row) => ({ at: row.bucket, ...usageFrom(row) }));
}
/** Nearest-rank percentile over an unsorted sample. */
export function percentile(values, p) {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index];
}
export function latencyStats(values) {
  return {
    count: values.length,
    p50: percentile(values, 50),
    p90: percentile(values, 90),
    p99: percentile(values, 99),
  };
}
export function sessions(db, options) {
  if (options?.sessionIDs !== undefined && options.sessionIDs.length === 0) return [];
  const range = options?.range;
  const filter = buildWhere(
    range,
    options?.filters,
    "COALESCE(st.created_at, st.recorded_at)",
    "st.",
  );
  const limit = options?.limit ?? 20;
  const clauses = filter.where === "" ? [] : [filter.where.slice("WHERE ".length)];
  const params = [...filter.params];
  // The session row is for a range, so its prompt count has to be for that
  // range too: a 7-day row must not show the prompts of the session's whole
  // history. The placeholders sit in the SELECT list, before the WHERE ones.
  const promptRange = [];
  const promptParams = [];
  if (range?.from !== undefined) {
    promptRange.push("p.created_at >= ?");
    promptParams.push(range.from);
  }
  if (range?.to !== undefined) {
    promptRange.push("p.created_at < ?");
    promptParams.push(range.to);
  }
  const promptClause = promptRange.length > 0 ? ` AND ${promptRange.join(" AND ")}` : "";
  if (options?.sessionIDs !== undefined) {
    // A specific set of sessions (the subagents of one session): the group by
    // then reads one index range per session instead of every step recorded.
    const ids = options.sessionIDs.slice(0, 500);
    clauses.push(`st.session_id IN (${ids.map(() => "?").join(", ")})`);
    params.push(...ids);
  }
  const rows = db
    .query(`SELECT st.session_id, s.title, s.directory, s.parent_id,
              GROUP_CONCAT(DISTINCT st.provider_id) AS providers,
              GROUP_CONCAT(DISTINCT st.model_id) AS models,
              (SELECT COUNT(*) FROM prompts p WHERE p.session_id = st.session_id${promptClause}) AS prompts,
              COUNT(*) AS steps,
              COALESCE(SUM(st.input_tokens), 0) AS input,
              COALESCE(SUM(st.cache_read), 0) AS cached,
              COALESCE(SUM(st.cache_write), 0) AS cacheWrite,
              COALESCE(SUM(st.output_tokens), 0) AS output,
              COALESCE(SUM(st.reasoning_tokens), 0) AS reasoning,
              COALESCE(SUM(st.cost), 0) AS cost,
              COALESCE(SUM(st.list_cost), 0) AS listCost,
              MIN(COALESCE(st.created_at, st.recorded_at)) AS first_at,
              MAX(COALESCE(st.completed_at, st.created_at, st.recorded_at)) AS last_at
       FROM steps st
       LEFT JOIN sessions s ON s.session_id = st.session_id
       ${clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : ""}
       GROUP BY st.session_id
       ORDER BY last_at DESC
       LIMIT ?`)
    .all(...promptParams, ...params, limit);
  // The host's session cost includes compactions and titles; the session row
  // has to include them too, or it disagrees with the line's `sess` segment.
  const other = otherUsageBySession(db, range, options?.filters);
  return rows.map((row) => {
    const usage = usageFrom(row);
    const extra = other.get(row.session_id)?.cost ?? 0;
    return {
      ...usage,
      cost: usage.cost + extra,
      sessionID: row.session_id,
      parentID: row.parent_id ?? undefined,
      title: row.title ?? undefined,
      directory: row.directory ?? undefined,
      providers: row.providers ? row.providers.split(",").filter(Boolean) : [],
      models: row.models ? row.models.split(",").filter(Boolean) : [],
      prompts: row.prompts ?? 0,
      otherCost: extra,
      firstAt: row.first_at ?? undefined,
      lastAt: row.last_at ?? undefined,
      cacheHitRatio: cacheHitRatio(usage),
    };
  });
}
/** Sessions whose parent is `parentID`: the subagents of one session. */
export function childSessionIDs(db, parentID) {
  return db
    .query("SELECT session_id FROM sessions WHERE parent_id = ? ORDER BY session_id")
    .all(parentID)
    .map((row) => row.session_id);
}
/** Session usage rows for a specific set of sessions (subagent rollups). */
export function sessionUsageOf(db, sessionIDs, filters) {
  return sessions(db, { sessionIDs, limit: sessionIDs.length, filters });
}
/** A turn is finished when its last step ended without asking for more tools. */
function turnFinished(finish) {
  return finish !== null && finish !== "" && finish !== "tool-calls";
}
function stepUsage(row) {
  return {
    steps: 1,
    input: row.input_tokens ?? 0,
    cached: row.cache_read ?? 0,
    cacheWrite: row.cache_write ?? 0,
    output: row.output_tokens ?? 0,
    reasoning: row.reasoning_tokens ?? 0,
    cost: row.cost ?? 0,
    listCost: row.list_cost ?? 0,
  };
}
/** Structural view of a recorded step, so the shared cache-drop rule applies. */
function stepMessage(row) {
  return {
    type: "assistant",
    id: row.message_id,
    time: {
      created: row.created_at ?? row.recorded_at,
      firstToken: row.first_token_at ?? undefined,
      streamed: row.streamed_at ?? undefined,
      completed: row.completed_at ?? undefined,
    },
    model:
      row.provider_id !== null && row.model_id !== null
        ? { providerID: row.provider_id, id: row.model_id, variant: row.variant ?? undefined }
        : undefined,
    tokens: {
      input: row.input_tokens ?? 0,
      output: row.output_tokens ?? 0,
      reasoning: row.reasoning_tokens ?? 0,
      cache: { read: row.cache_read ?? 0, write: row.cache_write ?? 0 },
    },
    finish: row.finish ?? undefined,
  };
}
/** Cache losses inside a turn; the first step is measured against the previous turn. */
function turnDrops(bucket, carried) {
  const drops = [];
  let reference = carried === undefined ? undefined : stepMessage(carried);
  for (const row of bucket) {
    const message = stepMessage(row);
    const drop = cacheDrop(reference, message);
    if (drop !== undefined) {
      drops.push({ messageID: row.message_id, tokens: drop, gapMs: stepGap(reference, message) });
    }
    reference = message;
  }
  return drops;
}
/** The turn's measured rates and the first step's TTFT. */
function turnRates(bucket) {
  let produced = 0;
  let window = 0;
  let decodeProduced = 0;
  let decodeWindow = 0;
  for (const row of bucket) {
    const tokens = (row.output_tokens ?? 0) + (row.reasoning_tokens ?? 0);
    if (row.created_at !== null && row.streamed_at !== null && row.streamed_at > row.created_at) {
      produced += tokens;
      window += row.streamed_at - row.created_at;
    }
    const start = row.first_token_at ?? row.created_at;
    if (start !== null && row.streamed_at !== null && row.streamed_at > start) {
      decodeProduced += tokens;
      decodeWindow += row.streamed_at - start;
    }
  }
  const first = bucket[0];
  const ttft =
    first !== undefined && first.created_at !== null && first.first_token_at !== null
      ? Math.max(0, first.first_token_at - first.created_at)
      : undefined;
  return {
    tps: tokensPerSecond(decodeProduced, 0, decodeWindow),
    requestTps: tokensPerSecond(produced, 0, window),
    ttft,
  };
}
/**
 * Assemble the finished turn in `bucket`, or nothing while its last step still
 * asks for tools. `carried` always follows the last step seen, so the next turn
 * can compare its first request against it.
 */
function closeTurn(bucket, promptAt, carried, previous) {
  const last = bucket[bucket.length - 1];
  if (last === undefined) return { turn: undefined, carried };
  // A running turn is not history, but its last step is still the last thing
  // the provider saw: the next turn compares against it.
  if (!turnFinished(last.finish)) return { turn: undefined, carried: last };
  const totals = emptyUsage();
  for (const row of bucket) addUsage(totals, stepUsage(row));
  const providerID = last.provider_id ?? undefined;
  const modelID = last.model_id ?? undefined;
  const variant = last.variant ?? undefined;
  const endAt = last.completed_at ?? last.created_at ?? last.recorded_at;
  // A turn starts when the first request goes out; a step recorded without its
  // own start stamp falls back to the prompt that opened the turn.
  const firstAt = bucket[0]?.created_at ?? promptAt;
  const rates = turnRates(bucket);
  return {
    turn: {
      sessionID: last.session_id,
      promptAt,
      endAt,
      durationMs: firstAt !== undefined && endAt > firstAt ? endAt - firstAt : undefined,
      // The gap is against the previous *turn*, not the previous prompt row:
      // a synthetic system-reminder prompt can sit between two user turns.
      promptGapMs:
        promptAt !== undefined && previous?.promptAt !== undefined
          ? Math.max(0, promptAt - previous.promptAt)
          : undefined,
      providerID,
      modelID,
      variant,
      providerChanged:
        previous?.providerID !== undefined &&
        providerID !== undefined &&
        previous.providerID !== providerID,
      modelChanged:
        previous !== undefined &&
        previous.providerID === providerID &&
        `${previous.modelID ?? ""}#${previous.variant ?? ""}` !==
          `${modelID ?? ""}#${variant ?? ""}`,
      steps: bucket.length,
      latest: stepUsage(last),
      totals,
      drops: turnDrops(bucket, carried),
      finish: last.finish ?? undefined,
      tps: rates.tps,
      requestTps: rates.requestTps,
      ttft: rates.ttft,
    },
    carried: last,
  };
}
/**
 * The last step before the range, per session: a turn at the start of a range
 * must still see the cache it inherited. The seek mirrors `cachePairs` — one
 * index hit per session, never the whole history.
 */
function boundarySteps(db, sessionIDs, from) {
  const seek = db.query(`SELECT message_id, session_id, provider_id, model_id, variant,
            input_tokens, cache_read, cache_write, output_tokens, reasoning_tokens, cost, list_cost,
            created_at, first_token_at, streamed_at, recorded_at, completed_at, finish
       FROM steps
      WHERE session_id = ? AND ${STEP_TIME} < ?
      ORDER BY ${STEP_TIME} DESC, message_id DESC LIMIT 1`);
  const map = new Map();
  for (const sessionID of sessionIDs) {
    const row = seek.get(sessionID, from);
    if (row !== null) map.set(sessionID, row);
  }
  return map;
}
/**
 * Finished turns, newest first. Steps belong to the newest prompt recorded at or
 * before them; a turn whose last step asked for tools is dropped, because it is
 * still running — the same rule the telemetry line follows.
 *
 * For one session the read is bounded by a window of the newest prompts. The
 * window grows until it holds `limit` finished turns: a prompt can be empty
 * (the host records a synthetic system-reminder next to the user prompt) and
 * the newest turn can still be running, so a fixed one-prompt margin is not
 * enough. `complete` means the window covers every prompt of the session.
 */
export function turns(db, options) {
  const requested = options?.limit ?? 50;
  const limit = Number.isFinite(requested) ? Math.max(0, Math.floor(requested)) : 50;
  const filter = buildWhere(options?.range, options?.filters);
  const baseClauses = filter.where === "" ? [] : [filter.where.slice("WHERE ".length)];
  const baseParams = [...filter.params];
  if (options?.sessionID !== undefined) {
    baseClauses.push("session_id = ?");
    baseParams.push(options.sessionID);
  }
  /** Read the turns inside the given prompt window, newest first. */
  function read(promptCount) {
    const clauses = [...baseClauses];
    const params = [...baseParams];
    const floor =
      options?.sessionID === undefined
        ? undefined
        : promptFloor(db, options.sessionID, promptCount);
    if (floor !== undefined) {
      clauses.push(`${STEP_TIME} >= ?`);
      params.push(floor);
    }
    const steps = db
      .query(`SELECT message_id, session_id, provider_id, model_id, variant,
                input_tokens, cache_read, cache_write, output_tokens, reasoning_tokens, cost, list_cost,
                created_at, first_token_at, streamed_at, recorded_at, completed_at, finish
           FROM steps ${clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : ""}
          ORDER BY session_id, ${STEP_TIME}, message_id`)
      .all(...params);
    // A range starts mid-session: the last step before it is still the cache
    // reference of the first turn in the range. It is never returned as a turn.
    const from = options?.range?.from;
    const boundary =
      from === undefined
        ? undefined
        : boundarySteps(db, new Set(steps.map((row) => row.session_id)), from);
    const promptClause =
      options?.sessionID === undefined
        ? ""
        : `WHERE session_id = ?${floor === undefined ? "" : " AND created_at >= ?"}`;
    const promptParams =
      options?.sessionID === undefined
        ? []
        : floor === undefined
          ? [options.sessionID]
          : [options.sessionID, floor];
    const promptRows = db
      .query(
        `SELECT session_id, created_at FROM prompts ${promptClause} ORDER BY session_id, created_at`,
      )
      .all(...promptParams);
    const promptsBySession = new Map();
    for (const row of promptRows) {
      if (row.created_at === null) continue;
      const list = promptsBySession.get(row.session_id) ?? [];
      list.push(row.created_at);
      promptsBySession.set(row.session_id, list);
    }
    const result = [];
    let sessionID;
    let bucket = [];
    let promptIndex = -2;
    let promptAt;
    // The last step the session ran before this turn: an idle gap between two
    // prompts is exactly when the provider's cache expires, so the first step
    // of a turn must be measured against it, not only against its own steps.
    let carried;
    function close() {
      const last = bucket[bucket.length - 1];
      if (last === undefined) {
        bucket = [];
        return;
      }
      const previous =
        result.length > 0 && result[result.length - 1].sessionID === last.session_id
          ? result[result.length - 1]
          : undefined;
      const closed = closeTurn(bucket, promptAt, carried, previous);
      carried = closed.carried;
      if (closed.turn !== undefined) result.push(closed.turn);
      bucket = [];
    }
    for (const row of steps) {
      if (row.session_id !== sessionID) {
        close();
        sessionID = row.session_id;
        promptIndex = -2;
        promptAt = undefined;
        carried = boundary?.get(row.session_id);
      }
      const time = row.created_at ?? row.recorded_at;
      const prompts = promptsBySession.get(row.session_id) ?? [];
      let index = -1;
      for (let candidate = prompts.length - 1; candidate >= 0; candidate -= 1) {
        if ((prompts[candidate] ?? Number.POSITIVE_INFINITY) <= time) {
          index = candidate;
          break;
        }
      }
      if (index !== promptIndex) {
        close();
        promptIndex = index;
        promptAt = index >= 0 ? prompts[index] : undefined;
      }
      bucket.push(row);
    }
    close();
    // Once the window reaches a prompt at or before the range's start, no older
    // prompt can be the newest one before a step inside the range: the window
    // already covers every turn the range can contain.
    const reachedRangeStart =
      options?.range?.from !== undefined && floor !== undefined && floor <= options.range.from;
    return { rows: result.reverse(), complete: floor === undefined || reachedRangeStart };
  }
  let promptCount = Math.max(1, limit + 1);
  for (;;) {
    const { rows, complete } = read(promptCount);
    if (rows.length >= limit || complete) return rows.slice(0, limit);
    const next = promptCount * 2 + 1;
    if (!Number.isFinite(next) || next <= promptCount) return rows.slice(0, limit);
    promptCount = next;
  }
}
/**
 * Creation time of the `count`-th newest prompt of a session, or undefined
 * when it has fewer. Used to bound the steps a `turns` read has to load.
 */
function promptFloor(db, sessionID, count) {
  const rows = db
    .query(
      "SELECT created_at FROM prompts WHERE session_id = ? AND created_at IS NOT NULL ORDER BY created_at DESC LIMIT ?",
    )
    .all(sessionID, count);
  return rows.length === count ? rows[count - 1].created_at : undefined;
}
// ---------------------------------------------------------------------------
// Filter pickers
// ---------------------------------------------------------------------------
/** Distinct models and providers, most used first. */
export function filterOptions(db) {
  const pick = (column) =>
    db
      .query(
        `SELECT ${column} AS value, COUNT(*) AS steps FROM steps WHERE ${column} IS NOT NULL GROUP BY ${column} ORDER BY steps DESC`,
      )
      .all()
      .map((row) => ({ value: row.value, steps: row.steps }));
  return { models: pick("model_id"), providers: pick("provider_id") };
}
//# sourceMappingURL=queries.js.map
