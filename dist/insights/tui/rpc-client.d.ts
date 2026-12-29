import type { OpenCodeClient } from "@opencode/client";
import type {
  BackfillInput,
  FiltersOutput,
  HostBackfillOutput,
  PanelInput,
  PanelOutput,
  PruneInput,
  RecordedEvent,
  SessionTotalsInput,
  SessionTotalsOutput,
  TurnsInput,
  TurnsOutput,
  VacuumInput,
  VacuumOutput,
  WipeInput,
} from "../shared/lib/contracts.js";
import type { BackfillResult, DbInfo, PruneResult, WipeResult } from "../shared/lib/types.js";
/**
 * Typed TUI client for the usage RPC. The contract uses JSON Schema, so the
 * generated client returns `unknown`; this wrapper is the one place the TUI
 * casts it back to the declared types. The desktop GUI has its own adapter in
 * `gui/api.ts`.
 */
export type UsageLocation = {
  directory?: string | undefined;
};
export type UsageApi = ReturnType<typeof usageApi>;
export declare function usageApi(
  client: OpenCodeClient,
  location?: UsageLocation | undefined,
): {
  panel: (input: PanelInput, signal?: AbortSignal) => Promise<PanelOutput>;
  turns: (input: TurnsInput, signal?: AbortSignal) => Promise<TurnsOutput>;
  sessionTotals: (input: SessionTotalsInput, signal?: AbortSignal) => Promise<SessionTotalsOutput>;
  filters: (signal?: AbortSignal) => Promise<FiltersOutput>;
  dbInfo: (signal?: AbortSignal) => Promise<DbInfo>;
  prune: (input: PruneInput, signal?: AbortSignal) => Promise<PruneResult>;
  wipe: (input: WipeInput, signal?: AbortSignal) => Promise<WipeResult>;
  vacuum: (input: VacuumInput, signal?: AbortSignal) => Promise<VacuumOutput>;
  backfill: (input: BackfillInput, signal?: AbortSignal) => Promise<BackfillResult>;
  backfillHost: (
    input: {
      confirm: true;
    },
    signal?: AbortSignal,
  ) => Promise<HostBackfillOutput>;
  onRecorded: (handler: (event: RecordedEvent) => void, signal?: AbortSignal) => () => void;
};
