import { Database } from "bun:sqlite";
/**
 * Optional, explicit backfill from OpenCode's own database. Only metadata and
 * sizes are copied into our database: the agent of known steps, prompt/notice
 * sizes and tool-output sizes. No prompt, response, tool content or file path
 * is stored. Runs as a maintenance action, never on the read path.
 */
export type HostBackfillResult = {
  agentSteps: number;
  prompts: number;
  contextItems: number;
};
export type HostFs = {
  exists: (path: string) => boolean;
  newest: (dir: string) => string | null;
};
export declare function hostDataDir(
  env?: Record<string, string | undefined>,
  platform?: string,
  home?: string,
): string;
/** Resolve OpenCode's database path for the current OS, or undefined when absent. */
export declare function resolveHostDbPath(
  env?: Record<string, string | undefined>,
  platform?: string,
  io?: HostFs,
  home?: string,
): string | undefined;
/** Import only derived metadata (agent, sizes, names) from the host database into ours. */
export declare function backfillFromHost(db: Database, hostPath: string): HostBackfillResult;
