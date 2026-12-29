import { createService, ServiceError } from "./service.js";
import { openStatsDbReadOnly } from "./stats/db.js";
const scope = globalThis;
let dbPath;
let readDb;
let service;
function read() {
  if (readDb === undefined) {
    if (dbPath === undefined)
      throw new ServiceError("unavailable", "the usage database is not configured");
    readDb = openStatsDbReadOnly(dbPath);
  }
  return readDb;
}
function closeRead() {
  readDb?.close();
  readDb = undefined;
}
function reopen() {
  try {
    read();
  } catch {
    // A missing database is reported by the next read; nothing to do here.
  }
}
function serializedPrices(entries) {
  if (entries === undefined) return undefined;
  return new Map(entries);
}
function run(request) {
  if (service === undefined)
    throw new ServiceError("unavailable", "the usage worker is not initialized");
  const maintenance =
    request.method === "prune" ||
    request.method === "wipe" ||
    request.method === "vacuum" ||
    request.method === "backfill" ||
    request.method === "backfillHost";
  if (maintenance) closeRead();
  try {
    switch (request.method) {
      case "panel":
        return service.panel(request.input);
      case "turns":
        return service.turnHistory(request.input);
      case "sessionTotals":
        return service.sessionTotals(request.input);
      case "filters":
        return service.filters();
      case "dbInfo":
        return service.dbInfo();
      case "prune":
        return service.prune(request.input);
      case "wipe":
        return service.wipe(request.input);
      case "vacuum":
        return service.compact(request.input);
      case "backfill":
        return service.backfill(request.input, serializedPrices(request.prices));
      case "backfillHost":
        return service.backfillHost(request.input);
    }
  } finally {
    if (maintenance) reopen();
  }
}
function failure(error) {
  if (error instanceof ServiceError) return { code: error.code, message: error.message };
  return { code: "unavailable", message: "用量数据库不可用" };
}
scope.onmessage = (event) => {
  const message = event.data;
  if ("type" in message && message.type === "init") {
    dbPath = message.dbPath;
    service = createService(read, { ...message.options, path: message.dbPath });
    closeRead();
    try {
      read();
      scope.postMessage({ type: "ready" });
    } catch (error) {
      scope.postMessage({ type: "error", error: failure(error) });
    }
    return;
  }
  const request = message;
  try {
    const result = run(request);
    scope.postMessage({ id: request.id, ok: true, result });
  } catch (error) {
    scope.postMessage({ id: request.id, ok: false, error: failure(error) });
  }
};
//# sourceMappingURL=stats-worker.js.map
