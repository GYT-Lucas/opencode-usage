import { existsSync } from "node:fs";
/**
 * 当前会话的行为统计：轮次/步数、模型与工具用时、TTFT/TPS、Token 明细。
 * 口径对齐 Rune 内置会话统计面板（2026-12-30 用面板数字反向验证）：
 * - 轮 = 顶层 user 提示数（parentID 为空）；步 = assistant 消息数
 * - 模型用时 = Σ(assistant completed − created)；工具用时 = Σ(tool part completed − ran)
 * - TTFT = 平均(firstToken − created)；TPS = Σ(输出+推理) ÷ Σ(streamed − firstToken)
 *   （流窗口时长含推理的生成时间，分子必须把 reasoning 算上，否则推理模型的生成速度被严重低估）
 * - Token 总量 = 未缓存输入 + 缓存读取 + 输出；缓存命中 = 缓存读取 ÷ 全部输入
 * 只统计该会话自身的消息行，不含子代理会话；fork 带来的父会话拷贝不计。
 */
import { getOpenCodeDbPath } from "../lib/opencode-db-path.js";
import { openOpenCodeSqliteReadOnly } from "../lib/opencode-sqlite.js";

export type SessionTokenStats = {
  /** Non-cached input tokens. */
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  /** input + cacheRead + output, the reference panel's total. */
  total: number;
};

export type SessionStats = {
  /** Top-level user prompts (轮). */
  prompts: number;
  /** Assistant messages, one per model call (步). */
  steps: number;
  /** Total model time, Σ(completed − created) over assistant messages. */
  modelMs: number;
  /** Total tool run time, Σ(completed − ran) over tool parts. */
  toolMs: number;
  /** Mean time to the first streamed token; absent without such samples. */
  ttftMs?: number;
  /** Mean generation rate in tok/s, output + reasoning over Σ(streamed − firstToken); absent without streamed samples. */
  tps?: number;
  /** Cache-hit share of all input, floored like the reference panel; absent without input. */
  cacheHitPct?: number;
  tokens: SessionTokenStats;
};

/** json_extract behind a validity guard, like the storage projections. */
function guardedScalar(path: string, column = "data"): string {
  return `CASE WHEN json_valid(${column}) THEN json_extract(${column}, '${path}') END`;
}

type StatsMessageRow = {
  type: unknown;
  parent_id: unknown;
  time_created: unknown;
  time_first_token: unknown;
  time_streamed: unknown;
  time_completed: unknown;
  tokens_input: unknown;
  tokens_output: unknown;
  tokens_reasoning: unknown;
  tokens_cache_read: unknown;
  tokens_cache_write: unknown;
};

type ToolPartRow = { time_ran: unknown; time_completed: unknown };

/** Finite numbers only; anything else (null, text, missing) reads as absent. */
function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** A duration that only counts when both ends exist, floored at zero like OpenCode's own stats. */
function span(from: number | undefined, to: number | undefined): number | undefined {
  if (from === undefined || to === undefined) return undefined;
  return Math.max(0, to - from);
}

const MESSAGE_COLUMNS = [
  "message.type AS type",
  guardedScalar("$.parentID") + " AS parent_id",
  guardedScalar("$.time.created") + " AS time_created",
  guardedScalar("$.time.firstToken") + " AS time_first_token",
  guardedScalar("$.time.streamed") + " AS time_streamed",
  guardedScalar("$.time.completed") + " AS time_completed",
  guardedScalar("$.tokens.input") + " AS tokens_input",
  guardedScalar("$.tokens.output") + " AS tokens_output",
  guardedScalar("$.tokens.reasoning") + " AS tokens_reasoning",
  guardedScalar("$.tokens.cache.read") + " AS tokens_cache_read",
  guardedScalar("$.tokens.cache.write") + " AS tokens_cache_write",
].join(", ");

const TOOL_PART_COLUMNS = [
  guardedScalar("$.time.ran") + " AS time_ran",
  guardedScalar("$.time.completed") + " AS time_completed",
].join(", ");

/**
 * Aggregates the stats of one session from OpenCode's local database. `undefined` when the
 * database is unreadable or the session has no rows, so a caller can hide the block silently.
 */
export async function sessionStats(
  sessionID: string,
  dbPath = getOpenCodeDbPath(),
): Promise<SessionStats | undefined> {
  if (!sessionID || !existsSync(dbPath)) return undefined;
  let conn;
  try {
    conn = await openOpenCodeSqliteReadOnly(dbPath);
  } catch {
    return undefined;
  }
  try {
    // The fork rule matches OpenCode's own usage stats: a fork starts with copies of its
    // parent's rows, all older than the fork, and only the parent counts them.
    const forkFilter =
      "(session.fork_session_id IS NULL OR message.time_created >= session.time_created)";
    let messageRows: StatsMessageRow[];
    let toolRows: ToolPartRow[];
    try {
      messageRows = conn.all<StatsMessageRow>(
        `SELECT ${MESSAGE_COLUMNS} FROM "session_message" AS message` +
          ` LEFT JOIN "session_v2" AS session ON session.id = message.session_id` +
          ` WHERE message.session_id = ? AND message.type IN ('user', 'assistant') AND ${forkFilter}`,
        [sessionID],
      );
      toolRows = conn.all<ToolPartRow>(
        `SELECT ${TOOL_PART_COLUMNS} FROM "session_part" WHERE session_id = ? AND type = 'tool'`,
        [sessionID],
      );
    } catch {
      // Older databases without json_extract or session_part: no stats rather than a broken window.
      return undefined;
    }
    if (messageRows.length === 0) return undefined;

    let prompts = 0;
    let steps = 0;
    let modelMs = 0;
    let ttftTotalMs = 0;
    let ttftSamples = 0;
    let streamedMs = 0;
    let reasoningTokens = 0;
    const tokens = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };
    for (const row of messageRows) {
      const created = finite(row.time_created);
      const firstToken = finite(row.time_first_token);
      const streamed = finite(row.time_streamed);
      const completed = finite(row.time_completed);
      if (row.type === "user") {
        // A top-level prompt has no parent message; subagent prompts carry one.
        if (row.parent_id === undefined || row.parent_id === null) prompts += 1;
        continue;
      }
      steps += 1;
      modelMs += span(created, completed) ?? 0;
      const ttft = span(created, firstToken);
      if (ttft !== undefined) {
        ttftTotalMs += ttft;
        ttftSamples += 1;
      }
      const stream = span(firstToken, streamed);
      if (stream !== undefined) streamedMs += stream;
      tokens.input += finite(row.tokens_input) ?? 0;
      tokens.output += finite(row.tokens_output) ?? 0;
      reasoningTokens += finite(row.tokens_reasoning) ?? 0;
      tokens.cacheRead += finite(row.tokens_cache_read) ?? 0;
      tokens.cacheWrite += finite(row.tokens_cache_write) ?? 0;
    }
    let toolMs = 0;
    for (const row of toolRows) {
      toolMs += span(finite(row.time_ran), finite(row.time_completed)) ?? 0;
    }

    const total = tokens.input + tokens.cacheRead + tokens.output;
    const allInput = tokens.input + tokens.cacheRead + tokens.cacheWrite;
    // The streamed window includes the reasoning a model generated before its answer, so the
    // rate must count reasoning tokens too — output alone made reasoning models look ~4× slower.
    const generated = tokens.output + reasoningTokens;
    return {
      prompts,
      steps,
      modelMs,
      toolMs,
      ...(ttftSamples > 0 ? { ttftMs: ttftTotalMs / ttftSamples } : {}),
      ...(streamedMs > 0 && generated > 0 ? { tps: generated / (streamedMs / 1000) } : {}),
      tokens: { ...tokens, total },
      ...(allInput > 0 && tokens.cacheRead > 0
        ? { cacheHitPct: Math.floor((tokens.cacheRead * 100) / allInput) }
        : {}),
    };
  } finally {
    conn.close();
  }
}
