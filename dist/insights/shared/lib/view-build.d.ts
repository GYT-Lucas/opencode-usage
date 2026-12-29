import {
  type ActivityPoint,
  type CacheModelRow,
  type CacheSeriesPoint,
  type LineFormatOptions,
} from "./panel-data.js";
import type {
  AgentUsage,
  CacheDropRow,
  CacheStats,
  ContextStats,
  ConversationUsage,
  CoverageReport,
  DbInfo,
  GapReport,
  LatencyGroupRow,
  LatencyReport,
  ModelUsage,
  Overview,
  PeriodGranularity,
  PeriodRow,
  ProviderRow,
  ProviderSummary,
  Recommendation,
  SessionUsage,
  StartCostRow,
  TtlEvidenceRow,
  TurnUsage,
} from "./types.js";
import {
  type NativeBlock,
  type NativeMetric,
  type NativeRow,
  type NativeTableRow,
  type NativeView,
} from "./view-model.js";
type ScopeUsage = {
  steps: number;
  input: number;
  cached: number;
  cacheWrite: number;
  output: number;
  reasoning: number;
  cost: number;
  listCost?: number | undefined;
  sessions?: number | undefined;
  prompts?: number | undefined;
  otherCost?: number | undefined;
  firstAt?: number | undefined;
  lastAt?: number | undefined;
  tps?: number | undefined;
  requestTps?: number | undefined;
  ttft?: number | undefined;
};
/** Native side panels are narrower than the TUI text chart: keep bars wide enough to read. */
export declare const NATIVE_CHART_COLUMNS = 28;
export declare function overviewView(data: {
  usage: Overview;
  session?: Overview | undefined;
  subagents?: readonly SessionUsage[] | undefined;
  range: string;
  activity?: readonly ActivityPoint[] | undefined;
  coverage?: CoverageReport | undefined;
  estimates?: boolean | undefined;
}): NativeView;
export type ModelViewExtras = {
  cache?: Map<string, CacheStats> | undefined;
  switches?:
    | Map<
        string,
        {
          changes: number;
          providerChanges: number;
          cacheLost: number;
        }
      >
    | undefined;
};
export declare function modelsView(
  rows: readonly ModelUsage[],
  extras?: ModelViewExtras,
  limit?: number,
  estimates?: boolean,
): NativeView;
export declare function providerSummaryView(
  rows: readonly ProviderSummary[],
  limit?: number,
  estimates?: boolean,
): NativeView;
export declare function agentsView(
  rows: readonly AgentUsage[],
  limit?: number,
  estimates?: boolean,
): NativeView;
export declare function tokensView(data: {
  tokens: number;
  steps: number;
  conversations: number;
  subagents: number;
  cacheHit: number | undefined;
  burn: {
    tokens: number;
    perHour: number;
  };
  context: ContextStats;
  start: readonly StartCostRow[];
  recommendations: readonly Recommendation[];
}): NativeView;
export declare function cacheChartBlocks(
  series: readonly CacheSeriesPoint[],
  options?: {
    summaryHit?: number | undefined;
    title?: string | undefined;
  },
): NativeBlock[];
export declare function cacheView(data: {
  drops: readonly CacheDropRow[];
  evidence: readonly TtlEvidenceRow[];
  gap?: GapReport | undefined;
  models?: readonly CacheModelRow[] | undefined;
  summary?: CacheStats | undefined;
  series?: readonly CacheSeriesPoint[] | undefined;
}): NativeView;
export declare function periodsView(
  rows: readonly PeriodRow[],
  granularity: PeriodGranularity,
  limit?: number,
  estimates?: boolean,
  totalSessions?: number,
): NativeView;
export declare function latencyView(
  report: LatencyReport,
  groups?: readonly LatencyGroupRow[] | undefined,
  limit?: number,
  estimates?: boolean,
  groupTitle?: string,
): NativeView;
export declare function conversationRows(
  rows: readonly ConversationUsage[],
  options: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    totalTokens: number;
  },
): NativeTableRow[];
export declare function sessionsView(
  rows: readonly SessionUsage[],
  convs: readonly ConversationUsage[],
  options: {
    limit?: number | undefined;
    estimates?: boolean | undefined;
    totalTokens: number;
    rollup?:
      | {
          subagentSteps: number;
          subagentCost: number;
          subagentListCost?: number | undefined;
        }
      | undefined;
  },
): NativeView;
export declare function dbView(data: {
  info: DbInfo;
  busy?: boolean | undefined;
  now: number;
  estimates?: boolean | undefined;
  maintenance: boolean;
}): NativeView;
export type TurnViewOptions = LineFormatOptions & {
  sessionTitles?: Map<string, string> | undefined;
  sort?: string | undefined;
};
export declare function turnRows(
  rows: readonly TurnUsage[],
  options?: TurnViewOptions,
): NativeRow[];
export declare function turnsView(
  rows: readonly TurnUsage[],
  options?: TurnViewOptions,
): NativeView;
export declare function turnsInsightsView(
  usage: ScopeUsage,
  rows: readonly TurnUsage[],
  options?: LineFormatOptions & {
    budget?: number | undefined;
  },
): NativeView;
export declare function providerRowsBlock(
  rows: readonly ProviderRow[],
  title: string,
  limit?: number,
  estimates?: boolean,
): NativeBlock;
export declare function cacheStatsMetrics(stats: CacheStats): NativeMetric[];
export declare function modelDetailView(
  title: string,
  stats: CacheStats,
  blocks: readonly NativeBlock[],
): NativeView;
export declare function sessionTurnsDetailView(
  title: string,
  rows: readonly TurnUsage[],
  options?: TurnViewOptions,
  more?: string | undefined,
): NativeView;
export declare function periodDetailView(
  title: string,
  data: {
    steps: number;
    series: readonly CacheSeriesPoint[];
    providers: readonly ProviderSummary[];
    estimates?: boolean | undefined;
  },
): NativeView;
export {};
