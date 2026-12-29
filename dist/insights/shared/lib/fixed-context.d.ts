import { type PanelLine, type PanelTone } from "./panel-data.js";
/**
 * Context: the host's live contextUsage snapshot for the session, plus the
 * range-aggregated Setup & rules prefix measured on up to six agent/project
 * samples, and the local growth/re-read attribution rolled up to the same
 * native categories. Pure: no I/O, no SDK, no clock.
 */
export type FixedContextRowKey =
  | "shell"
  | "reasoning"
  | "files"
  | "compaction"
  | "chat"
  | "media"
  | "codemode"
  | "agents"
  | "notices"
  | "cm_catalog"
  | "skills"
  | "mcp"
  | "baseline"
  | "agents_global"
  | "agents_local";
export declare const CONTEXT_SESSION_KEYS: readonly FixedContextRowKey[];
export declare const CONTEXT_SETUP_KEYS: readonly FixedContextRowKey[];
export declare const FIXED_CONTEXT_ROW_KEYS: readonly FixedContextRowKey[];
export declare const FIXED_CONTEXT_ROW_NAMES: Record<FixedContextRowKey, string>;
export type FixedContextRows = Record<FixedContextRowKey, number>;
export type FixedContextName = {
  label: string;
  tokens: number;
  chars?: number | undefined;
  refKind?: string | undefined;
  refSource?: string | undefined;
  toolName?: string | undefined;
};
export type FixedContextSkillEntry = {
  id: string;
  name: string;
  description?: string | undefined;
  autoinvoke?: boolean | undefined;
};
export type FixedContextPromptPart = {
  label: string;
  source: string;
  tokens: number;
  chars?: number | undefined;
};
export type FixedContextBucketItem = {
  id?: string | undefined;
  label: string;
  tokens: number;
  chars?: number | undefined;
  ref?:
    | {
        kind?: string | undefined;
        source?: string | undefined;
        messageID?: string | undefined;
        partID?: string | undefined;
        name?: string | undefined;
        toolName?: string | undefined;
      }
    | undefined;
};
export type FixedContextBucket = {
  id: string;
  tokens: number;
  count?: number | undefined;
  items?: readonly FixedContextBucketItem[] | undefined;
};
export type FixedContextStep = {
  seq?: number | undefined;
  messageID?: string | undefined;
  prompt: number;
  input: number;
  output: number;
  reasoning: number;
  cacheRead: number;
  cacheWrite: number;
  delta: number;
  primary?: FixedContextRowKey | undefined;
  label?: string | undefined;
};
export type FixedContextWindow = {
  measured: number;
  limit: number;
  compactionTrigger?: number | undefined;
  reserve?: number | undefined;
  lastOutput?: number | undefined;
  lastReasoning?: number | undefined;
  model?: string | undefined;
};
export type FixedContextCache = {
  last?:
    | {
        input: number;
        cacheRead: number;
        cacheWrite: number;
      }
    | undefined;
  session?:
    | {
        input: number;
        cacheRead: number;
        cacheWrite: number;
      }
    | undefined;
  misses?: number | undefined;
};
export type FixedContextUsage = {
  prompt?:
    | {
        source?: string | undefined;
        system?: readonly FixedContextPromptPart[] | undefined;
        tools?: readonly FixedContextPromptPart[] | undefined;
      }
    | undefined;
  window?: Record<string, unknown> | undefined;
  cache?: Record<string, unknown> | undefined;
  media?: Record<string, unknown> | undefined;
  buckets?: readonly FixedContextBucket[] | undefined;
  steps?: readonly FixedContextStep[] | undefined;
  throughSeq?: number | undefined;
  compacted?: boolean | undefined;
  compactionCount?: number | undefined;
  estimatedTotal?: number | undefined;
};
export type FixedContextSample = {
  agent: string;
  directory: string;
  sessionID: string;
  steps: number;
};
export type FixedContextMeasurement = {
  agent: string;
  directory: string;
  sessionID: string;
  steps: number;
  promptSource: "live" | "estimated";
  rows: FixedContextRows;
  names: Partial<Record<FixedContextRowKey, FixedContextName[]>>;
  counts: Partial<Record<FixedContextRowKey, number>>;
  window?: FixedContextWindow | undefined;
  cache?: FixedContextCache | undefined;
  media?:
    | {
        count: number;
        bytes: number;
      }
    | undefined;
  stepsDetail?: readonly FixedContextStep[] | undefined;
  throughSeq?: number | undefined;
  compacted?: boolean | undefined;
  compactionCount?: number | undefined;
  estimatedTotal?: number | undefined;
};
export type FixedContextTableRow = {
  key: FixedContextRowKey;
  name: string;
  count?: number | undefined;
  more?: number | undefined;
  perRequest: number;
  inPeriod: number;
  share: number;
  names: FixedContextName[];
  allNames: FixedContextName[];
};
export type FixedContextTable = {
  rows: FixedContextTableRow[];
  perRequest: number;
  inPeriod: number;
  agents: number;
  coveredSteps: number;
  totalSteps: number;
  estimated: boolean;
  window?: FixedContextWindow | undefined;
};
export type ContextGrowthRow = {
  category: FixedContextRowKey;
  count: number;
  entered: number;
  reread: number;
};
export type FixedContextState = {
  measurements: readonly FixedContextMeasurement[];
  sessionMeasurement?: FixedContextMeasurement | undefined;
  totalSteps: number;
  loading: boolean;
  unavailable: boolean;
  error?: string | undefined;
  growth?: readonly ContextGrowthRow[] | undefined;
  growthTruncated?: boolean | undefined;
};
/** Map a local attribution source key to the native context category. */
export declare function contextCategoryOfSource(key: string): FixedContextRowKey;
export declare const CONTEXT_TOP_ITEMS = 20;
export declare const SKILL_OVERHEAD_CHARS = 433;
export declare const SKILL_ENTRY_CHARS = 85;
export declare function fixedContextUsageOf(raw: unknown): FixedContextUsage | undefined;
export declare function normalizeSkills(raw: unknown): FixedContextSkillEntry[];
/** Normalise one host contextUsage answer into the snapshot payload. */
export declare function fixedContextOfSample(
  sample: FixedContextSample,
  usage: FixedContextUsage,
  skills?: readonly FixedContextSkillEntry[],
): FixedContextMeasurement;
/** Ratio of reused cached prompt tokens in the current host snapshot. */
export declare function contextCacheHitOf(measurement: FixedContextMeasurement): number | undefined;
/** Aggregate the setup categories across several agent/project samples. */
export declare function aggregateFixedContext(
  measurements: readonly FixedContextMeasurement[],
  totalSteps: number,
): FixedContextTable;
export declare function fixedContextRowExplanation(key: FixedContextRowKey): string;
export declare function fixedContextCategoryTone(key: FixedContextRowKey): PanelTone;
export declare function fixedContextRowDetailLines(
  state: FixedContextState,
  rowKey: FixedContextRowKey,
  width: number,
): PanelLine[];
/** Format the merged Context section: live host composition + range setup + growth/re-read. */
export declare function fixedContextLines(state: FixedContextState, width: number): PanelLine[];
