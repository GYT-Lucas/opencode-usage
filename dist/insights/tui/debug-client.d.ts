import type { OpenCodeClient } from "@opencode/client";
import type { DebugInfo } from "../shared/lib/contracts.js";
import type { UsageLocation } from "./rpc-client.js";
export { formatBytes } from "../shared/lib/text.js";
export type DebugDetails = Record<string, unknown>;
/**
 * Client-side half of the debug system: every surface reports to the server,
 * which owns the log file. A debug write is fire-and-forget; warn and error
 * also reach the local console so a developer sees them immediately.
 */
export type { DebugInfo } from "../shared/lib/contracts.js";
export type DebugClient = {
  debug(enabled: boolean, message: string, details?: DebugDetails): void;
  warn(message: string, details?: DebugDetails): void;
  error(message: string, cause?: unknown): void;
  info(): Promise<DebugInfo | undefined>;
  clear(): Promise<void>;
};
export declare function createDebugClient(
  client: () => OpenCodeClient,
  location?: () => UsageLocation | undefined,
): DebugClient;
