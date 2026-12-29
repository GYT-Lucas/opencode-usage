import { sanitizeSettingsEnvelope } from "../shared/lib/settings.js";
import { errorMessage } from "../shared/lib/text.js";
import { UsageInsightsSettings } from "./bindings.js";
function callOptions(options) {
  const directory = options.location?.()?.directory;
  return directory === undefined ? {} : { location: { directory } };
}
export function createSettingsSync(options) {
  let stopEvents;
  let stopped = false;
  function rpc() {
    const client = options.client();
    if (typeof client.rpc !== "function") return undefined;
    try {
      return client.rpc(UsageInsightsSettings);
    } catch {
      return undefined;
    }
  }
  async function refresh(force = false) {
    const client = rpc();
    if (!client) {
      if (!stopped) options.onLoadError?.("the settings service is unavailable");
      return;
    }
    try {
      const next = sanitizeSettingsEnvelope(await client.get({}, callOptions(options)));
      if (stopped) return;
      if (!force && options.canApply && !options.canApply(next)) return;
      options.set(next);
    } catch (cause) {
      if (!stopped) options.onLoadError?.(errorMessage(cause));
    }
  }
  function connect() {
    stopped = false;
    stopEvents?.();
    stopEvents = undefined;
    const client = rpc();
    if (client) {
      try {
        stopEvents = client.events.on("updated", (event) => {
          if (stopped) return;
          try {
            const next = sanitizeSettingsEnvelope(event.data);
            if (options.acceptEvent) {
              if (!options.acceptEvent(next)) return;
            } else if (options.canApply && !options.canApply(next)) {
              return;
            }
            if (!stopped) options.set(next);
          } catch (cause) {
            if (!stopped) options.onLoadError?.(errorMessage(cause));
          }
        });
      } catch (cause) {
        options.onLoadError?.(errorMessage(cause));
      }
    }
    void refresh();
  }
  async function update(patch) {
    if (stopped) return;
    const client = rpc();
    if (!client) {
      options.onSaveError?.("the settings service is unavailable");
      return;
    }
    try {
      const saved = sanitizeSettingsEnvelope(await client.set({ patch }, callOptions(options)));
      if (!stopped) options.set(saved);
    } catch (cause) {
      if (stopped) return;
      options.onSaveError?.(errorMessage(cause));
      await refresh(true);
    }
  }
  async function reset() {
    if (stopped) return;
    const client = rpc();
    if (!client) {
      options.onSaveError?.("the settings service is unavailable");
      return;
    }
    try {
      const saved = sanitizeSettingsEnvelope(await client.reset({}, callOptions(options)));
      if (!stopped) options.set(saved);
    } catch (cause) {
      if (stopped) return;
      options.onSaveError?.(errorMessage(cause));
      await refresh(true);
    }
  }
  return {
    connect,
    refresh,
    update,
    reset,
    stop: () => {
      stopped = true;
      stopEvents?.();
      stopEvents = undefined;
    },
  };
}
//# sourceMappingURL=settings-client.js.map
