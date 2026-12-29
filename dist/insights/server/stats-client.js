import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export class StatsError extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "StatsError";
    this.code = code;
  }
}
const QUEUE_LIMIT = 8;
/** A read should answer quickly; a stuck worker is replaced. */
const READ_TIMEOUT_MS = 10_000;
/**
 * Prune, wipe, backfill and especially vacuum rewrite the file and can
 * legitimately take minutes on a large history. They still get a watchdog, but
 * one that does not kill a healthy maintenance operation halfway through.
 */
const MAINTENANCE_TIMEOUT_MS = 5 * 60_000;
const START_TIMEOUT_MS = 5_000;
const MAINTENANCE_METHODS = new Set(["prune", "wipe", "vacuum", "backfill", "backfillHost"]);
function defaultWorkerUrl() {
  try {
    const js = new URL("./stats-worker.js", import.meta.url);
    if (existsSync(fileURLToPath(js))) return js;
    const ts = new URL("./stats-worker.ts", import.meta.url);
    if (existsSync(fileURLToPath(ts))) return ts;
  } catch {
    // Fall through to the in-process service.
  }
  return undefined;
}
export class StatsClient {
  config;
  worker;
  startPromise;
  starting;
  startAbort;
  abortStart;
  fallbackService;
  fallbackMode = false;
  stopped = false;
  nextID = 1;
  pending = new Map();
  constructor(config) {
    this.config = config;
  }
  /**
   * Apply new service options. A live worker is stopped and restarted on the
   * next request, so a settings change cannot leave a query formatted with the
   * previous labels or still allow a maintenance action the server just
   * disabled. Reads in flight are rejected as `unavailable`; the client
   * retries them on its next refresh.
   */
  reconfigure(options) {
    this.config.options = options;
    // The fallback service captured the previous options; recreate it on the
    // next call. The worker reads them from its init message.
    this.fallbackService = undefined;
    // A worker that is still starting was launched with the previous init
    // message. Abort it without switching to the fallback; the request waiting
    // on it gets an `unavailable` error and the next one starts with the new
    // options.
    if (this.worker !== undefined || this.starting !== undefined) {
      // A normal settings change is not a failure; do not log it as one.
      this.hardReset("the usage service was reconfigured", false);
    }
  }
  /** A request with no caller-side cancellation. */
  request(method, input, options = {}) {
    if (this.stopped)
      return Promise.reject(new StatsError("unavailable", "the usage service is stopped"));
    if (this.fallbackMode) return Promise.resolve().then(() => this.callService(method, input));
    return this.ensureWorker().then(() => {
      if (this.stopped) throw new StatsError("unavailable", "the usage service is stopped");
      if (this.fallbackMode) return this.callService(method, input);
      if (this.pending.size >= QUEUE_LIMIT)
        throw new StatsError("busy", "too many usage requests are already running");
      return this.send(method, input, options.signal);
    });
  }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.rejectAll(new StatsError("unavailable", "the usage service stopped"));
    // If a worker is still starting, resolve its start promise and terminate
    // it. Without this the worker can survive a plugin reload: the pending
    // request never settles, and a late `ready` attaches a live worker to a
    // stopped client.
    this.abortStart?.();
    this.startAbort?.();
    this.abortStart = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    this.starting = undefined;
    this.startPromise = undefined;
  }
  callService(method, input) {
    const service = (this.fallbackService ??= this.config.fallback());
    switch (method) {
      case "panel":
        return service.panel(input);
      case "turns":
        return service.turnHistory(input);
      case "sessionTotals":
        return service.sessionTotals(input);
      case "filters":
        return service.filters();
      case "dbInfo":
        return service.dbInfo();
      case "prune":
        return service.prune(input);
      case "wipe":
        return service.wipe(input);
      case "vacuum":
        return service.compact(input);
      case "backfill":
        return service.backfill(input, this.config.priceTable?.());
      case "backfillHost":
        return service.backfillHost(input);
    }
  }
  ensureWorker() {
    if (this.worker !== undefined) return Promise.resolve();
    if (this.startPromise !== undefined) return this.startPromise;
    const url = this.config.workerUrl?.() ?? defaultWorkerUrl();
    if (url === undefined) {
      this.useFallback("the worker entrypoint was not found");
      return Promise.resolve();
    }
    const ctor = globalThis.Worker;
    if (ctor === undefined) {
      this.useFallback("this runtime has no worker support");
      return Promise.resolve();
    }
    this.startPromise = new Promise((resolve) => {
      let settled = false;
      let worker;
      try {
        worker = new ctor(url);
      } catch (error) {
        this.useFallback(
          error instanceof Error ? error.message : "the usage worker could not be created",
        );
        resolve();
        return;
      }
      this.starting = worker;
      let timer;
      const finish = (ok, reason, useFallback = true) => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        this.startPromise = undefined;
        this.starting = undefined;
        this.startAbort = undefined;
        this.abortStart = undefined;
        // stop() may run while the worker is starting. Resolve the start
        // promise for the request waiting on it, but never attach the worker
        // or switch the client to the fallback after shutdown.
        if (this.stopped) {
          worker.terminate();
          this.worker = undefined;
          resolve();
          return;
        }
        if (!ok) {
          worker.terminate();
          if (useFallback) this.useFallback(reason ?? "the usage worker did not start");
        }
        resolve();
      };
      this.startAbort = () => finish(false, "the usage service stopped", false);
      this.abortStart = () => finish(false, "the usage service was reconfigured", false);
      timer = setTimeout(
        () => finish(false, "the usage worker did not start in time"),
        this.config.timeouts?.start ?? START_TIMEOUT_MS,
      );
      worker.onmessage = (event) => {
        const message = event.data;
        if (message?.type === "ready") {
          // A stop or a start failure may have settled this start already; a
          // late `ready` must not attach a live worker to a stopped client.
          if (settled) {
            worker.terminate();
            return;
          }
          this.worker = worker;
          this.attach(worker);
          finish(true);
          return;
        }
        if (message?.type === "error") {
          finish(false, message.error?.message ?? "the usage worker failed to start");
        }
      };
      worker.onerror = (event) => {
        finish(false, event.message || "the usage worker failed to start");
      };
      try {
        worker.postMessage({
          type: "init",
          dbPath: this.config.dbPath,
          options: this.config.options,
        });
      } catch (error) {
        finish(
          false,
          error instanceof Error ? error.message : "the usage worker could not be initialized",
        );
      }
    });
    return this.startPromise;
  }
  attach(worker) {
    worker.onmessage = (event) => this.receive(event.data);
    worker.onerror = (event) => {
      this.config.log?.(`usage worker failed: ${event.message}`);
      this.worker = undefined;
      this.rejectAll(new StatsError("unavailable", "the usage worker stopped"));
    };
  }
  receive(message) {
    if (message === null || typeof message !== "object") return;
    const payload = message;
    if (typeof payload.id !== "number") return;
    const pending = this.pending.get(payload.id);
    if (pending === undefined) return;
    this.settle(payload.id, pending);
    if (payload.ok === true) {
      pending.resolve(payload.result);
      return;
    }
    const code = payload.error?.code ?? "unavailable";
    pending.reject(new StatsError(code, payload.error?.message ?? "the usage request failed"));
  }
  timeoutFor(method) {
    if (MAINTENANCE_METHODS.has(method)) {
      return this.config.timeouts?.maintenance ?? MAINTENANCE_TIMEOUT_MS;
    }
    return this.config.timeouts?.read ?? READ_TIMEOUT_MS;
  }
  send(method, input, signal) {
    const worker = this.worker;
    if (worker === undefined)
      throw new StatsError("unavailable", "the usage worker is not running");
    const id = this.nextID++;
    const prices = method === "backfill" ? this.config.priceTable?.() : undefined;
    return new Promise((resolve, reject) => {
      const pending = {
        resolve: resolve,
        reject,
        timer: setTimeout(() => {
          this.settle(id, pending);
          pending.reject(new StatsError("unavailable", "the usage request timed out"));
          this.hardReset("the usage request timed out");
        }, this.timeoutFor(method)),
      };
      if (signal !== undefined) {
        if (signal.aborted) {
          clearTimeout(pending.timer);
          reject(new StatsError("unavailable", "the usage request was cancelled"));
          return;
        }
        const abort = () => {
          this.settle(id, pending);
          reject(new StatsError("unavailable", "the usage request was cancelled"));
        };
        signal.addEventListener("abort", abort, { once: true });
        pending.removeAbort = () => signal.removeEventListener("abort", abort);
      }
      this.pending.set(id, pending);
      try {
        worker.postMessage({
          id,
          method,
          input,
          ...(prices !== undefined ? { prices: [...prices.entries()] } : {}),
        });
      } catch {
        this.settle(id, pending);
        pending.reject(new StatsError("unavailable", "the usage worker stopped"));
      }
    });
  }
  settle(id, pending) {
    clearTimeout(pending.timer);
    pending.removeAbort?.();
    this.pending.delete(id);
  }
  rejectAll(error) {
    for (const [id, pending] of this.pending) {
      this.settle(id, pending);
      pending.reject(error);
    }
  }
  hardReset(message, log = true) {
    if (log) this.config.log?.(message);
    this.rejectAll(new StatsError("unavailable", message));
    // Settle a start that is still waiting, without treating it as a worker
    // failure that would switch the client to the fallback.
    this.abortStart?.();
    this.abortStart = undefined;
    this.worker?.terminate();
    this.worker = undefined;
    this.starting?.terminate();
    this.starting = undefined;
    this.startPromise = undefined;
  }
  useFallback(reason) {
    this.fallbackMode = true;
    this.config.log?.(`usage worker unavailable, using the in-process service: ${reason}`);
  }
}
//# sourceMappingURL=stats-client.js.map
