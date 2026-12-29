import type { ContextStats, ConversationUsage, SourceAttribution, StartCostRow } from "./types.js";
import type { NativeView } from "./view-model.js";
export type RecommendationDetailData =
  | {
      rule: "long-context";
      stats: ContextStats;
    }
  | {
      rule: "shell-output" | "subagent-reports" | "unused-skill";
      attribution: SourceAttribution;
    }
  | {
      rule: "heavy-start";
      start: readonly StartCostRow[];
    }
  | {
      rule: "long-conversation";
      conversations: readonly ConversationUsage[];
    };
export declare function recommendationDetailView(
  title: string,
  rule: string,
  data: RecommendationDetailData | undefined,
  estimates?: boolean,
): NativeView;
