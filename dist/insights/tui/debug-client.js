import { errorMessage } from "../shared/lib/text.js";
import { UsageInsightsDebugRpc } from "./bindings.js";
export { formatBytes } from "../shared/lib/text.js";
const PREFIX = "[用量统计]";
function safeDetails(details) {
  if (details === undefined) return undefined;
  try {
    return JSON.stringify(details);
  } catch {
    return "[无法序列化的详情]";
  }
}
function callOptions(location) {
  const directory = location?.()?.directory;
  return directory === undefined ? {} : { location: { directory } };
}
export function createDebugClient(client, location) {
  function rpc() {
    const value = client();
    if (typeof value.rpc !== "function") return undefined;
    return value.rpc(UsageInsightsDebugRpc);
  }
  function send(level, message, details) {
    const target = rpc();
    if (target === undefined) return;
    try {
      void target
        .write({ level, message, details: safeDetails(details) }, callOptions(location))
        .catch(() => {});
    } catch {
      // The debug channel is optional.
    }
  }
  return {
    debug(enabled, message, details) {
      if (enabled) send("debug", message, details);
    },
    warn(message, details) {
      console.warn(`${PREFIX} ${message}`, details ?? "");
      send("warn", message, details);
    },
    error(message, cause) {
      console.error(`${PREFIX} ${message}`, cause ?? "");
      send("error", message, { error: errorMessage(cause) });
    },
    async info() {
      const target = rpc();
      if (target === undefined) return undefined;
      try {
        const result = await target.info({}, callOptions(location));
        return typeof result.path === "string" && typeof result.bytes === "number"
          ? { path: result.path, bytes: result.bytes }
          : undefined;
      } catch {
        return undefined;
      }
    },
    async clear() {
      const target = rpc();
      if (target === undefined) return;
      try {
        await target.clear({}, callOptions(location));
      } catch {
        // Nothing to clear if the server is unreachable.
      }
    },
  };
}
//# sourceMappingURL=debug-client.js.map
