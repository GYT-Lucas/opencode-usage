import { UsageInsights } from "./bindings.js";
export function usageApi(client, location) {
  const rpc = client.rpc(UsageInsights);
  const options = (signal) => ({
    ...(location !== undefined && location.directory !== undefined
      ? { location: { directory: location.directory } }
      : {}),
    ...(signal !== undefined ? { signal } : {}),
  });
  return {
    panel: (input, signal) => rpc.panel(input, options(signal)),
    turns: (input, signal) => rpc.turns(input, options(signal)),
    sessionTotals: (input, signal) => rpc.sessionTotals(input, options(signal)),
    filters: (signal) => rpc.filters({}, options(signal)),
    dbInfo: (signal) => rpc.dbInfo({}, options(signal)),
    prune: (input, signal) => rpc.prune(input, options(signal)),
    wipe: (input, signal) => rpc.wipe(input, options(signal)),
    vacuum: (input, signal) => rpc.vacuum(input, options(signal)),
    backfill: (input, signal) => rpc.backfill(input, options(signal)),
    backfillHost: (input, signal) => rpc.backfillHost(input, options(signal)),
    onRecorded: (handler, signal) =>
      rpc.events.on(
        "recorded",
        (event) => handler(event.data),
        signal === undefined ? undefined : { signal },
      ),
  };
}
//# sourceMappingURL=rpc-client.js.map
