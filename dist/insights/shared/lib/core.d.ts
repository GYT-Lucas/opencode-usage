/**
 * Pure turn accounting shared by the TUI line, the server recorder and the
 * stats engine.
 *
 * Everything here operates on structural shapes that mirror the session
 * messages published by OpenCode, so the logic stays testable without a host
 * runtime.
 */
export type ModelRefLike = {
  providerID: string;
  id: string;
  variant?: string | undefined;
};
export type AssistantMessage = {
  type: "assistant";
  id: string;
  time?:
    | {
        created?: number | undefined;
        firstToken?: number | undefined;
        streamed?: number | undefined;
        completed?: number | undefined;
      }
    | undefined;
  model?: ModelRefLike | undefined;
  tokens?:
    | {
        input?: number | undefined;
        output?: number | undefined;
        reasoning?: number | undefined;
        cache?:
          | {
              read?: number | undefined;
              write?: number | undefined;
            }
          | undefined;
      }
    | undefined;
  cost?: number | undefined;
  /** List-price estimate for a step the host reported as costing nothing. */
  listCost?: number | undefined;
  finish?: string | null | undefined;
  rawFinish?: string | null | undefined;
};
export type PromptMessage = {
  type: "user" | "synthetic" | "system";
  id?: string | undefined;
  time?:
    | {
        created?: number | undefined;
      }
    | undefined;
};
export type TranscriptMessage =
  | AssistantMessage
  | PromptMessage
  | {
      type: string;
      id?: string | undefined;
      time?:
        | {
            created?: number | undefined;
          }
        | undefined;
    };
/** Accumulated token usage for a group of assistant steps. */
export type Totals = {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  cacheWrite: number;
  cost: number;
  /** Sum of list-price estimates for steps the host reported as $0. */
  listCost: number;
  steps: number;
};
export type CacheDrop = {
  messageID: string;
  /** Tokens that were expected to hit the prompt cache but did not. */
  tokens: number;
  /** `cache.read` of the step that was used as the reuse reference. */
  prevCached: number;
  /** Time between the reference step's completion and this step's request. */
  gapMs: number | undefined;
};
export type TurnStats = {
  /** Wall clock time of the last step's completion. */
  endAt: number | undefined;
  /** Creation time of the first settled step of the turn. */
  startAt: number | undefined;
  /** Creation time of the prompt that opened this turn. */
  promptAt: number | undefined;
  /** Time between the previous prompt and this turn's prompt. */
  promptGapMs: number | undefined;
  providerID: string | undefined;
  modelID: string | undefined;
  variant: string | undefined;
  /** Provider ID differs from the previous turn in the same transcript. */
  providerChanged: boolean;
  /** Provider is the same but the model or variant differs. */
  modelChanged: boolean;
  totals: Totals;
  /** Passed through from the caller (session-wide accumulated usage). */
  session: Totals | undefined;
  /**
   * Prompt-side usage of the last finished step: the context the turn ended
   * with. Summing `input`/`cached` over the steps of a turn counts the same
   * re-sent prompt once per step, which is not what a context view means.
   */
  latest: Totals;
  drops: CacheDrop[];
  cacheDropTokens: number;
  cacheExpired: boolean;
  /** Assistant steps in the turn. */
  steps: number;
};
export type TurnSegment = {
  assistants: AssistantMessage[];
  prompt: TranscriptMessage | undefined;
};
/** Message types that open a turn: a run of assistants belongs to the last one. */
export declare const PROMPT_BOUNDARIES: ReadonlySet<string>;
/**
 * Split a transcript into turns. A turn is a run of assistant steps opened by
 * a prompt boundary (`user`, `synthetic`, `system`). Idle notices, info
 * messages, compactions and shell entries keep the current turn open so a
 * single execution is never split in two.
 */
export declare function transcriptSegments(messages: readonly TranscriptMessage[]): TurnSegment[];
/**
 * The last `count` segments, found by walking the transcript backwards. The
 * live line only needs the turn that just ended and the one before it, and a
 * long session holds tens of thousands of messages: the tail walk stops as
 * soon as it has them, instead of building a segment for every turn.
 */
export declare function transcriptTail(
  messages: readonly TranscriptMessage[],
  count: number,
): TurnSegment[];
export declare function tokenCounts(message: AssistantMessage): {
  input: number;
  output: number;
  reasoning: number;
  read: number;
  write: number;
};
export declare function totalize(steps: readonly AssistantMessage[]): Totals;
/**
 * The identity of a model reference: the provider it runs through, the model
 * and its variant. Two steps with the same key ran the same thing the same way,
 * which is what `modelChanged` compares.
 */
export declare function identityKey(model: ModelRefLike | undefined): string | undefined;
export declare function cacheRead(message: AssistantMessage | undefined): number;
export declare function stepCreated(message: AssistantMessage | undefined): number | undefined;
export declare function stepEnd(message: AssistantMessage | undefined): number | undefined;
/**
 * Which identity the two steps must share for a reuse loss to be measurable.
 * `provider` is the strict one: two providers are two caches, so a switch
 * between them is not a loss but a different cache. `model` drops that test,
 * for the reports that measure what an identity change costs: forfeiting the
 * previous provider's cache is exactly the cost they report.
 */
export type CacheDropScope = "provider" | "model";
/**
 * Cache reuse loss against a reference step, mirroring OpenCode's own
 * `turn-usage` heuristic: only comparable when the model is identical, and
 * OpenAI's API reports small reads that are not worth flagging.
 */
export declare function cacheDrop(
  reference: AssistantMessage | undefined,
  current: AssistantMessage,
  scope?: CacheDropScope,
): number | undefined;
/**
 * Milliseconds the prompt cache sat idle before the next request: the previous
 * step's last provider activity to the next step's request.
 *
 * `stepEnd` is not the right start for this measurement: OpenCode stamps a
 * step's completion after its tools have run, so a long tool call would read as
 * a near-zero idle gap and hide the expiry it caused.
 */
export declare function stepGap(
  reference: AssistantMessage | undefined,
  current: AssistantMessage,
): number | undefined;
/**
 * Streaming duration of a step: request start to the last streamed chunk. The
 * host's `streamed` stamp marks the end of streaming, so this is the window a
 * generation rate belongs to — not a time to first token, which the session
 * messages do not record.
 */
export declare function stepStreamMs(message: AssistantMessage): number | undefined;
/**
 * Tokens produced per second over a window. For a step the window is the
 * streaming one: request start to the last streamed chunk (`created` →
 * `streamed`) — `completed` marks the end of the step, which for a tool-call
 * step happens after the tool calls were handled. Returns undefined when the
 * window or the produced tokens are unknown. Single definition, shared by the
 * recorder (which stores it per step) and the latency view.
 */
export declare function tokensPerSecond(
  produced: number,
  from: number | undefined,
  to: number | undefined,
): number | undefined;
/**
 * Output-plus-reasoning tokens per second of a step over its decode window:
 * from the first streamed token to the end of the body. This is OpenCode's
 * definition, so the value matches the TUI and Desktop; a step recorded before
 * `firstToken` existed falls back to the request dispatch, as the host does.
 */
export declare function stepTps(message: AssistantMessage): number | undefined;
/**
 * Output-plus-reasoning tokens per second over the whole request: from request
 * dispatch to the end of the body. It includes TTFT and is the conservative
 * rate, shown as `rtps` beside `tps`.
 */
export declare function stepRequestTps(message: AssistantMessage): number | undefined;
/** Milliseconds from request dispatch to the first streamed token. */
export declare function stepTtft(message: AssistantMessage): number | undefined;
/**
 * True when a step has final numbers. A step that is still streaming reports
 * partial tokens (usually zero) and no cache read yet, so reading it would
 * render an empty line and invent a cache-expiry warning against it.
 */
export declare function isSettledStep(message: AssistantMessage): boolean;
/**
 * Compute the stats of the most recent turn in a transcript, including the
 * comparison against the previous turn (a provider or model switch, and cache
 * reuse).
 *
 * Returns undefined while the newest turn is still being generated: the line
 * appears when a turn ends, never with the zeroes of an in-flight response.
 */
export declare function computeTurn(
  messages: readonly TranscriptMessage[],
  session?: Totals,
): TurnStats | undefined;
/** True when a cache drop is small enough to be provider noise. */
export declare function isNoiseDrop(providerID: string | undefined, drop: number): boolean;
export type LineTone = "base" | "muted" | "warning";
export type LineSegment = {
  text: string;
  tone: LineTone;
};
export type LineLabels = {
  delta: string;
  turn: string;
  session: string;
  step: string;
  steps: string;
  input: string;
  cached: string;
  output: string;
  reasoning: string;
  cost: string;
  /** Prefix for a list-price estimate, e.g. `cost ≈ $0.03`. */
  estimate: string;
  cacheExpired: string;
  providerChanged: string;
  modelChanged: string;
};
/**
 * How the turn segment counts prompt usage. `latest` shows the prompt size the
 * turn ended with — the context view, and what OpenCode's own turn-token debug
 * line reports. `sum` adds every step of the turn: the billing view, where a
 * tool-call loop re-sends (and re-reads) the same context once per step.
 */
export type TurnTotalsView = "latest" | "sum";
export type LineFields = {
  clock: boolean;
  delta: boolean;
  model: boolean;
  variant: boolean;
  turn: boolean;
  session: boolean;
  reasoning: boolean;
  cost: boolean;
  cacheExpiry: boolean;
};
export declare const DEFAULT_LABELS: LineLabels;
export declare const DEFAULT_FIELDS: LineFields;
export declare function formatClock(ms: number): string;
export declare function formatDuration(ms: number): string;
export declare function formatTokens(value: number): string;
export declare function formatCost(value: number): string;
/**
 * Charged and estimated money as one string. A mixed total keeps both parts
 * visible so list price is never mistaken for money that was charged:
 * `$0.12 + ≈ $3.40`. Returns undefined when there is no money to show.
 */
export declare function formatMoney(
  charged: number,
  estimated: number,
  marker?: string,
): string | undefined;
/**
 * The list-equivalent total for a compact table cell: charged money plus the
 * estimates, marked with `≈` when any part is estimated.
 */
export declare function formatSpend(charged: number, estimated: number, marker?: string): string;
/**
 * The buckets the line displays, derived from a totals group. `input` is the
 * *uncached* part of the prompt (fresh input plus cache writes, i.e. what the
 * debug line's `new` counts on the prompt side), `prompt` is the whole prompt
 * of the request and `output` is everything the model generated (visible output
 * + reasoning). OpenCode's own debug line reconciles with these:
 * `new = in + out` and `total = prompt + out`, with `prompt = in + cached`.
 * The stored buckets stay raw; only the display folds.
 */
export type DisplayTotals = Totals & {
  /** Whole prompt of the request: fresh input + cached reads + cache writes. */
  prompt: number;
};
export declare function displayTotals(totals: Totals): DisplayTotals;
/**
 * The session totals as the line's `sess` segment alone. The Desktop badge
 * shows this while a turn is running: the turn has no final numbers yet, so
 * the badge reports the session's accumulated spend and this is its tooltip.
 */
export declare function formatSessionLine(
  totals: Totals,
  options?: {
    labels?: Partial<LineLabels>;
    fields?: Partial<LineFields>;
    estimates?: boolean;
  },
): string;
/**
 * Render the telemetry line as toned segments. The caller maps tones onto
 * theme colors; `formatLine` joins the segments as plain text.
 */
export declare function formatLineSegments(
  stats: TurnStats,
  options?: {
    labels?: Partial<LineLabels>;
    fields?: Partial<LineFields>;
    turnTotals?: TurnTotalsView;
    estimates?: boolean;
  },
): LineSegment[];
export declare function formatLine(
  stats: TurnStats,
  options?: {
    labels?: Partial<LineLabels>;
    fields?: Partial<LineFields>;
    turnTotals?: TurnTotalsView;
    estimates?: boolean;
  },
): string;
