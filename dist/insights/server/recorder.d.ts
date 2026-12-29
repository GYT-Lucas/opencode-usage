import type { Database } from "bun:sqlite";
import type { PriceFn } from "../shared/lib/pricing.js";
/**
 * Event-driven recorder. Every handler is idempotent and defensive: the
 * plugin must never break a session because an event arrived in an
 * unexpected shape, so unknown events are ignored and malformed payloads are
 * dropped rather than thrown.
 *
 * Everything written comes from the event stream: the step's provider, model
 * and variant, its tokens, its timing and its outcome. Pure with respect to
 * its inputs (database plus events) so the whole recording policy can be
 * unit-tested without the plugin runtime.
 */
export type SessionModelRef = {
  id: string;
  providerID: string;
  variant?: string | undefined;
};
export type TokenUsageLike = {
  input?: number | undefined;
  output?: number | undefined;
  reasoning?: number | undefined;
  cache?:
    | {
        read?: number | undefined;
        write?: number | undefined;
      }
    | undefined;
};
export type RecorderEventData = {
  sessionID?: string | undefined;
  assistantMessageID?: string | undefined;
  /** Host usage source: `generate`, `compaction` or `title`. */
  source?: string | undefined;
  inboxID?: string | undefined;
  item?:
    | {
        type?: string | undefined;
        payload?:
          | {
              text?: string | undefined;
            }
          | undefined;
      }
    | undefined;
  /** Tool-call ID and name on the tool events; skill ID on skill activation. */
  id?: string | undefined;
  name?: string | undefined;
  text?: string | undefined;
  content?: unknown;
  /** Agent a step or a session runs as. */
  agent?: string | undefined;
  started?: number | undefined;
  model?: SessionModelRef | undefined;
  previous?: SessionModelRef | undefined;
  tokens?: TokenUsageLike | undefined;
  cost?: number | undefined;
  finish?: string | undefined;
  rawFinish?: string | undefined;
  reason?: string | undefined;
  location?:
    | {
        directory?: string | undefined;
      }
    | undefined;
  parentID?: string | undefined;
  title?: string | undefined;
};
export type RecorderEvent = {
  /** Host event ID: the idempotency key for usage and compaction rows. */
  id?: string | undefined;
  type: string;
  created?: number | undefined;
  data?: RecorderEventData | undefined;
};
export type PendingStep = {
  messageID: string;
  sessionID: string;
  started: number | undefined;
  firstToken: number | undefined;
  streamed: number | undefined;
  model: SessionModelRef | undefined;
  agent?: string | undefined;
};
export type RecorderOptions = {
  /** Clock override, for tests. */
  now?: (() => number) | undefined;
  /**
   * List-price estimate for a step the host reported as costing nothing.
   * Undefined keeps the recorder on charged money alone.
   */
  price?: PriceFn | undefined;
};
export type Recorder = {
  /** Apply one session event. Unknown or malformed events are ignored. */
  handleEvent(event: RecorderEvent): void;
  pendingFor(sessionID: string): PendingStep | undefined;
};
export declare function createRecorder(db: Database, options?: RecorderOptions): Recorder;
