import type { Database } from "bun:sqlite";
import type { FixedContextSample } from "../../shared/lib/fixed-context.js";
import type {
  AgentUsage,
  ContextStats,
  ConversationUsage,
  Recommendation,
  SourceAttribution,
  StartCostRow,
} from "../../shared/lib/types.js";
export { billedTokens } from "../../shared/lib/usage.js";
export type {
  AgentUsage,
  ContextStats,
  ConversationUsage,
  Recommendation,
  SourceAttribution,
  StartCostRow,
} from "../../shared/lib/types.js";
export type { FixedContextSample } from "../../shared/lib/fixed-context.js";
import { type Filters, type Range } from "./queries.js";
/** Usage grouped by the agent each step ran as. */
export declare function agents(db: Database, range?: Range, filters?: Filters): AgentUsage[];
/**
 * Group steps of the selection by the root of their session tree. Sub-agent
 * sessions roll into the conversation that spawned them.
 */
export declare function conversations(
  db: Database,
  range?: Range,
  filters?: Filters,
): ConversationUsage[];
export declare function contextStats(db: Database, range?: Range, filters?: Filters): ContextStats;
/** Median size of the first step's context, per agent, for sessions started in the range. */
export declare function startCost(
  db: Database,
  range?: Range,
  filters?: Pick<Filters, "sessionID">,
): StartCostRow[];
export type BurnRate = {
  tokens: number;
  perHour: number;
};
/** Tokens carried or generated in the last five hours, and the hourly pace. */
export declare function last5hTokens(db: Database, now: number, filters?: Filters): BurnRate;
/**
 * Attribute the growth of context between consecutive steps to the items
 * inserted in the window, and count how many later steps re-read each share.
 * Computed in linear time per session: items and steps are sorted once and a
 * two-pointer window separates the pair scan of the reference implementation.
 */
export declare function sourceAttribution(
  db: Database,
  range?: Range,
  filters?: Filters,
): SourceAttribution;
/** The advice rules, ordered by impact and capped at five. */
export declare function recommend(input: {
  context: ContextStats;
  sources: SourceAttribution;
  startCost: readonly StartCostRow[];
  conversations: readonly ConversationUsage[];
  totalTokens: number;
}): Recommendation[];
/**
 * Up to six agent+directory groups with the most steps, each with a recent
 * sample session. A `preferSessionID` (the session the panel was opened in) is
 * used for its own group when it belongs to it.
 */
/** The open session as a measurement sample, independent of the selected range. */
export declare function fixedContextSessionSample(
  db: Database,
  sessionID: string,
): FixedContextSample | undefined;
export declare function fixedContextSamples(
  db: Database,
  range?: Range,
  sessionID?: string,
  preferSessionID?: string,
): FixedContextSample[];
