import type { Database } from "bun:sqlite";
/**
 * Write side of the stats engine. Every function is idempotent and sanitizes
 * whatever came from the host event stream or an imported dump.
 */
export type StepRecord = {
  messageID: string;
  sessionID: string;
  /** The provider the model ran through, as OpenCode configured it (`opencode-go`). */
  providerID?: string | undefined;
  modelID?: string | undefined;
  variant?: string | undefined;
  /** The agent the step ran as, when the host reported one. */
  agent?: string | undefined;
  input?: number | undefined;
  output?: number | undefined;
  reasoning?: number | undefined;
  cacheRead?: number | undefined;
  cacheWrite?: number | undefined;
  cost?: number | undefined;
  /**
   * List-price estimate for a step the host reported as costing nothing.
   * `0` means a known free model; `NULL` means charged money or an unknown
   * price.
   */
  listCost?: number | undefined;
  createdAt?: number | undefined;
  /** When the provider streamed the step's first output token. */
  firstTokenAt?: number | undefined;
  streamedAt?: number | undefined;
  completedAt?: number | undefined;
  finish?: string | undefined;
  /** Clock of the recording itself, defaults to `Date.now()`. */
  recordedAt?: number | undefined;
};
export type PromptRecord = {
  sessionID: string;
  messageID: string;
  createdAt?: number | undefined;
  /** Size of the prompt text in characters; 0 when unknown/legacy. */
  sizeChars?: number | undefined;
  /** `prompt`, `notice`, `subagent` or `tool:<name>` for background results. */
  kind?: string | undefined;
};
/** One item that entered the context: a tool output or a skill activation. */
export type ContextItemRecord = {
  id: string;
  sessionID: string;
  at?: number | undefined;
  kind: string;
  name?: string | undefined;
  sizeChars?: number | undefined;
  messageID?: string | undefined;
};
/** A completed compaction. The kind is fixed by the writer, not the caller. */
export type CompactionRecord = {
  sessionID: string;
  messageID?: string | undefined;
  at?: number | undefined;
};
/**
 * Usage with no assistant step behind it (a compaction or a title generation).
 * `id` is the host event ID: it is the primary key, so a replay is ignored
 * instead of counted again.
 */
export type UsageRecord = {
  id: string;
  sessionID: string;
  source: string;
  at?: number | undefined;
  cost?: number | undefined;
  input?: number | undefined;
  output?: number | undefined;
  reasoning?: number | undefined;
  cacheRead?: number | undefined;
  cacheWrite?: number | undefined;
};
export type SessionRecord = {
  sessionID: string;
  parentID?: string | undefined;
  directory?: string | undefined;
  title?: string | undefined;
  startedAt?: number | undefined;
};
/**
 * Insert or refresh an assistant step. Idempotent by message ID so replayed
 * events, restarts and NDJSON imports never duplicate usage. A non-null field
 * (the provider, the model, the finish reason) survives a re-record with `NULL`
 * through COALESCE. `list_cost` follows the opposite rule: a step that becomes
 * charged loses its estimate, and an estimate survives a replay that carries
 * no price table.
 *
 * The provider is the identity every view groups by, so it is validated as a
 * token before it is stored: a value that is not a provider id is recorded as
 * absent instead of becoming a grouping key.
 */
export declare function recordStep(db: Database, record: StepRecord): void;
/**
 * Insert usage that has no assistant step of its own. The host event ID is the
 * primary key: a replayed event is ignored, so the totals never double count a
 * compaction or a title generation delivered more than once.
 */
export declare function recordUsage(db: Database, record: UsageRecord): void;
export declare function recordPrompt(db: Database, record: PromptRecord): void;
/** Record one tool/skill item that entered the context. Idempotent by event ID. */
export declare function recordContextItem(db: Database, record: ContextItemRecord): void;
/**
 * Insert the compaction timeline row. The host event ID is the idempotency
 * key; the table holds compactions only, so there is no kind to choose.
 */
export declare function recordCompaction(db: Database, record: CompactionRecord): void;
export declare function upsertSession(db: Database, record: SessionRecord): void;
