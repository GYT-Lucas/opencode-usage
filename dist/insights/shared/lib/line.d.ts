import {
  type LineFields,
  type LineLabels,
  type LineTone,
  type Totals,
  type TranscriptMessage,
  type TurnStats,
  type TurnTotalsView,
} from "./core.js";
import type { PriceFn } from "./pricing.js";
/**
 * Adapter between the host's session messages and the pure turn accounting in
 * `core`, plus the plain-text parts the TUI line is made of.
 *
 * The host types are shadowed structurally: the plugin only reads fields it
 * relies on, so a host refactor degrades the line instead of breaking setup.
 */
export type RuntimeModelRef = {
  providerID?: string | undefined;
  id?: string | undefined;
  variant?: string | undefined;
};
export type RuntimeTokenUsage = {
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
export type RuntimeMessage = {
  id?: string | undefined;
  type?: string | undefined;
  time?:
    | {
        created?: number | undefined;
        firstToken?: number | undefined;
        streamed?: number | undefined;
        completed?: number | undefined;
      }
    | undefined;
  model?: RuntimeModelRef | undefined;
  tokens?: RuntimeTokenUsage | undefined;
  cost?: number | undefined;
  /** Only present in tests/fixtures; the host message carries `cost` alone. */
  listCost?: number | undefined;
  finish?: string | null | undefined;
  rawFinish?: string | null | undefined;
};
export type RuntimeSessionInfo = {
  cost?: number | undefined;
  tokens?: RuntimeTokenUsage | undefined;
  time?:
    | {
        created?: number | undefined;
      }
    | undefined;
};
export type LinePart = {
  text: string;
  tone: LineTone;
};
/**
 * Convert host messages into the structural transcript `core` understands.
 *
 * When `price` is provided, a step the host reported as costing nothing gets a
 * list-price estimate here. The line is computed from the host transcript, so
 * this is the only place the live line can learn the estimate without reading
 * the plugin database.
 */
export declare function toTranscript(
  messages: readonly RuntimeMessage[],
  price?: PriceFn | undefined,
): TranscriptMessage[];
/**
 * Convert only the messages of the last `segments` turns.
 *
 * The line is computed from the tail of a transcript (`computeTurn` walks it
 * backwards), so converting the whole session was pure waste: on a long session
 * it cost milliseconds at every turn end, on the thread that also paints the
 * agent's output. Walking backwards costs what the last turns hold.
 */
export declare function toTranscriptTail(
  messages: readonly RuntimeMessage[],
  segments?: number,
  price?: PriceFn | undefined,
): TranscriptMessage[];
export declare function sessionTotals(
  info: RuntimeSessionInfo | undefined,
  listCost?: number,
): Totals | undefined;
/**
 * The telemetry line as renderable parts: each segment plus the muted
 * separators between them, so the TUI can color every part independently.
 */
export declare function lineParts(
  stats: TurnStats | undefined,
  options?: {
    labels?: Partial<LineLabels>;
    fields?: Partial<LineFields>;
    turnTotals?: TurnTotalsView;
    estimates?: boolean;
  },
): LinePart[];
/** Plain text of the same line, useful for tests and logs. */
export declare function lineText(parts: readonly LinePart[]): string;
