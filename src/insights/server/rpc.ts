import { Rpc } from "@opencode/plugin/rpc";
import { usageContract } from "../shared/lib/contracts.js";

export type {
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
  UsageFormat,
  VacuumInput,
  VacuumOutput,
  WipeInput,
} from "../shared/lib/contracts.js";

/** Host-bound binding of the pure usage contract in `gui/lib/contracts.ts`. */
export const UsageInsights = Rpc.define(usageContract);
