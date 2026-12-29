import type { Database } from "bun:sqlite";
import { type LineFormatOptions } from "../shared/lib/panel-data.js";
import { type PriceTable } from "../shared/lib/pricing.js";
import type {
  BackfillInput,
  FiltersOutput,
  HostBackfillOutput,
  PanelInput,
  PanelOutput,
  PruneInput,
  SessionTotalsInput,
  SessionTotalsOutput,
  TurnsInput,
  TurnsOutput,
  VacuumInput,
  VacuumOutput,
  WipeInput,
} from "./rpc.js";
import {
  type BackfillResult,
  type DbInfo,
  type PruneResult,
  type WipeResult,
} from "./stats/maintenance.js";
export type ServiceErrorCode = "busy" | "unavailable" | "disabled" | "invalid";
export declare class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  constructor(code: ServiceErrorCode, message: string);
}
export type ServiceOptions = {
  /** Database file path, for maintenance and for the `db` view. */
  path: string;
  /** `false` hides list-price estimates and disables the backfill. */
  pricing: boolean;
  /** `false` exposes read methods only. */
  maintenance: boolean;
  /** `false` returns a redacted path instead of the absolute one. */
  exposePaths: boolean;
  /** Formatting options shared by the panel and the turn history. */
  format: LineFormatOptions;
  /** Server-side catalog for the historical backfill. */
  priceTable?: (() => PriceTable | undefined) | undefined;
  /** Environment used to locate OpenCode's database for the host backfill. */
  env?: Record<string, string | undefined> | undefined;
  /** Explicit host database path (tests or non-standard installs). */
  hostDbPath?: string | undefined;
};
export type Service = ReturnType<typeof createService>;
export declare function createService(
  db: () => Database,
  options: ServiceOptions,
): {
  panel: (input: PanelInput) => PanelOutput;
  turnHistory: (input: TurnsInput) => TurnsOutput;
  sessionTotals: (input: SessionTotalsInput) => SessionTotalsOutput;
  filters: () => FiltersOutput;
  dbInfo: () => DbInfo;
  prune: (input: PruneInput) => PruneResult;
  wipe: (input: WipeInput) => WipeResult;
  compact: (input: VacuumInput) => VacuumOutput;
  backfill: (input: BackfillInput, table?: PriceTable | undefined) => BackfillResult;
  backfillHost: (input: { confirm: true }) => HostBackfillOutput;
};
