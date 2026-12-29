import type { PriceTable } from "../shared/lib/pricing.js";
import type { Service, ServiceErrorCode, ServiceOptions } from "./service.js";
/**
 * Server-side client for the database worker. It starts the worker lazily,
 * keeps a bounded queue in front of it, and falls back to an in-process
 * service when a worker cannot start (development, unsupported runtime).
 *
 * The worker runs every panel query off the server's event loop. A request
 * that hangs is terminated with the worker and reported as `unavailable`; the
 * next request starts a fresh one.
 */
export type StatsErrorCode = ServiceErrorCode;
export declare class StatsError extends Error {
  readonly code: StatsErrorCode;
  constructor(code: StatsErrorCode, message: string);
}
export type StatsMethod =
  | "panel"
  | "turns"
  | "sessionTotals"
  | "filters"
  | "dbInfo"
  | "prune"
  | "wipe"
  | "vacuum"
  | "backfill"
  | "backfillHost";
export type StatsClientOptions = {
  /** Absolute database path, resolved by the server plugin. */
  dbPath: string;
  /** Options passed to the worker's service. */
  options: Omit<ServiceOptions, "path" | "priceTable">;
  /** Current server catalog for a backfill. */
  priceTable?: (() => PriceTable | undefined) | undefined;
  /** In-process service used when the worker cannot start. */
  fallback: () => Service;
  /** Worker entrypoint override, for tests. */
  workerUrl?: (() => URL | undefined) | undefined;
  /** Timeout overrides, for tests. */
  timeouts?:
    | {
        read?: number;
        maintenance?: number;
        start?: number;
      }
    | undefined;
  /** Diagnostics sink. */
  log?: ((message: string) => void) | undefined;
};
export declare class StatsClient {
  private readonly config;
  private worker;
  private startPromise;
  private starting;
  private startAbort;
  private abortStart;
  private fallbackService;
  private fallbackMode;
  private stopped;
  private nextID;
  private readonly pending;
  constructor(config: StatsClientOptions);
  /**
   * Apply new service options. A live worker is stopped and restarted on the
   * next request, so a settings change cannot leave a query formatted with the
   * previous labels or still allow a maintenance action the server just
   * disabled. Reads in flight are rejected as `unavailable`; the client
   * retries them on its next refresh.
   */
  reconfigure(options: Omit<ServiceOptions, "path" | "priceTable">): void;
  /** A request with no caller-side cancellation. */
  request<T>(
    method: StatsMethod,
    input: unknown,
    options?: {
      signal?: AbortSignal | undefined;
    },
  ): Promise<T>;
  stop(): void;
  private callService;
  private ensureWorker;
  private attach;
  private receive;
  private timeoutFor;
  private send;
  private settle;
  private rejectAll;
  private hardReset;
  private useFallback;
}
