import type { OpenCodeClient } from "@opencode/client";
import {
  type FixedContextMeasurement,
  type FixedContextSample,
} from "../shared/lib/fixed-context.js";
/**
 * Client-side bridge to OpenCode's experimental context measurement and skill
 * catalog. Shared by the TUI and the Desktop. The measurement stays in client
 * memory and never sends labels, paths or content to the server.
 */
export type FixedContextResult = {
  measurements: FixedContextMeasurement[];
  sessionMeasurement?: FixedContextMeasurement | undefined;
  unavailable: boolean;
  error?: string | undefined;
};
export type FixedContextClient = {
  measure(
    samples: readonly FixedContextSample[],
    sessionSample?: FixedContextSample | undefined,
    signal?: AbortSignal,
  ): Promise<FixedContextResult>;
};
export declare function createFixedContextClient(client: OpenCodeClient): FixedContextClient;
