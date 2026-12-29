import { type PanelLine } from "./panel-data.js";
import type {
  AgentUsage,
  ContextStats,
  ConversationUsage,
  Recommendation,
  SourceAttribution,
  StartCostRow,
} from "./types.js";
export declare function agentsLines(
  rows: readonly AgentUsage[],
  width: number,
  limit?: number,
  estimates?: boolean,
): PanelLine[];
export declare function conversationLines(
  rows: readonly ConversationUsage[],
  width: number,
  options: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    totalTokens: number;
  },
): PanelLine[];
export declare function sourceLines(attribution: SourceAttribution, width: number): PanelLine[];
/** Placeholder replaced by the TUI/Desktop with the live fixed-context table. */
export declare function fixedContextSlotLine(): PanelLine;
export declare function startCostLines(rows: readonly StartCostRow[], width: number): PanelLine[];
export declare function recommendationsLines(
  rows: readonly Recommendation[],
  width: number,
): PanelLine[];
export declare function tokensSummaryLines(data: {
  tokens: number;
  steps: number;
  conversations: number;
  subagents: number;
  cacheHit: number | undefined;
  burn: {
    tokens: number;
    perHour: number;
  };
  width: number;
}): PanelLine[];
export declare function contextRowNote(context: ContextStats, width: number): PanelLine;
