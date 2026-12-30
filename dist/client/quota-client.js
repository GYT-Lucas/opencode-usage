/**
 * The TUI's quota data: each folder's last snapshot, kept in signals so every surface
 * redraws when it changes. It asks the server over the quota RPC (`snapshot` when a surface
 * shows, `refresh` after a turn), applies every `changed` event, and asks again every minute
 * in case an event was missed. Watched sessions reload every second, so a session card picks
 * up each finished step right away (session stats only change when a message completes).
 * Nothing reaches OpenCode until a surface shows or a turn ends.
 *
 * Answers can arrive out of order. The newest snapshot per credential source wins; a snapshot
 * from a new `serverId` for the same folder always wins, as its revisions start over, and from
 * then on that folder's old server is ignored. Each folder keeps its own server and snapshots
 * when global tabs switch between folders. A session's model follows its newest revision;
 * its token totals come from the latest call about it.
 *
 * Every TUI on a shared background service hears the `changed` events of every folder, and each
 * folder's server plugin has its own `serverId`. A TUI takes only the events of its current
 * folder (`ownFolderEvents`). Calls keep the folder they named, even if a tab switches before
 * the answer arrives; events name the folder they update.
 */
import { sanitizeDisplayText } from "../lib/display-sanitize.js";
import { QuotaRpc } from "../rpc.js";
const POLL_INTERVAL_MS = 60_000;
/**
 * Watched sessions reload on their own, once a second: their stats (steps, tokens, model time)
 * change whenever a message completes, and a one-minute cadence made the session card sit
 * stale for up to a minute. Providers (quota) keep the minute poll — their APIs must not be
 * asked every second.
 */
const SESSION_POLL_INTERVAL_MS = 1_000;
const RPC_TIMEOUT_MS = 60_000;
/**
 * Short bounded backoff when OpenCode answers `rpc.unavailable` while a newly booted or
 * hourly-evicted Location is still registering the server plugin's RPC methods.
 */
const RPC_UNAVAILABLE_RETRY_DELAYS_MS = [300, 700, 1500];
/** Expire old sessions outside the most recently read unwatched sessions; always keep watched ones. */
const SESSION_VIEW_KEEP_MS = 5 * 60_000;
const SESSION_VIEW_KEEP_COUNT = 20;
function hostLocation(host) {
  return host.location ?? host.data.location?.default();
}
/**
 * The `acceptsEventFrom` of a TUI: only events from the folder its calls name, read when each
 * event arrives. An event that names no folder is dropped; the minute poll still updates.
 */
export function ownFolderEvents(host) {
  return (location) => {
    const own = hostLocation(host);
    return own !== undefined && location?.directory === own.directory;
  };
}
function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return { signal: AbortSignal.timeout(ms) };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const cancelTimeout = () => clearTimeout(timer);
  controller.signal.addEventListener("abort", cancelTimeout, { once: true });
  return { signal: controller.signal, cancelTimeout };
}
/**
 * Each call names the TUI's folder, so the server uses that folder's settings, and gives up
 * after a minute. The RPC client itself is made per call, never during setup.
 */
export function quotaCallOptions(host) {
  const location = hostLocation(host);
  if (location) return { location, ...timeoutSignal(RPC_TIMEOUT_MS) };
  if (host.locationOptional) return timeoutSignal(RPC_TIMEOUT_MS);
  throw new Error("OpenCode gave the TUI no location");
}
/** RPC calls reject with a plain `{ type, message }` object, not an Error. */
export function rpcErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return String(error);
}
/** The toast for a failed call: its reason, cleaned for the terminal. */
export function errorToast(error, title = "OpenCode Quota") {
  const message = sanitizeDisplayText(rpcErrorMessage(error));
  return { variant: "error", title, message };
}
/** True when OpenCode answered `rpc.unavailable` (no server plugin registered the quota RPC). */
export function isRpcUnavailable(error) {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "rpc.unavailable"
  );
}
export function reportFailure(error) {
  // OpenCode answers rpc.unavailable when no server plugin registered the quota RPC here.
  const hint = isRpcUnavailable(error)
    ? " (OpenCode Quota's server plugin is not loaded for this folder)"
    : "";
  console.warn(`[opencode-quota] failed to load quota: ${rpcErrorMessage(error)}${hint}`);
}
/**
 * @param onSnapshot called with every snapshot the client takes (from any call or event), so
 *   toasts can announce new reset notices.
 * @param onFailure called when a `snapshot` or `refresh` call made since the last `start()`
 *   fails, so a GUI window can say why it shows nothing or an older snapshot. A call made
 *   through an earlier `host.client` (a server since restarted) reports nothing here.
 */
export function createQuotaClient(createSignal, host, onSnapshot = () => {}, onFailure = () => {}) {
  const [folders, setFolders] = createSignal({});
  const [sessions, setSessions] = createSignal({});
  const [homeLine, setHomeLine] = createSignal("");
  /** Sessions on screen, with how many surfaces show each. */
  const watched = new Map();
  /** Surfaces on screen without a session (the status line on Home). */
  let globalWatchers = 0;
  let homeWatchers = 0;
  let running = false;
  /** Numbers every call; session token totals come only from a later call than the last one. */
  let calls = 0;
  const sessionCalls = new Map();
  const sessionRevisions = new Map();
  /** Least recently read first, including reads in the same millisecond. */
  const sessionReads = new Map();
  /** Bumped when the TUI stops: answers to calls made before then are dropped. */
  let mount = 0;
  /** Snapshot calls on their way, by session ("" for none), with their call numbers. */
  const loading = new Map();
  /** In-flight `notices` call number (0 when idle), keeping retries single-flight. */
  let loadingHomeLine = 0;
  /**
   * Directories where a full `rpc.unavailable` retry burst already exhausted since mount or the
   * last successful call. Subsequent polls probe once until a call succeeds and re-arms the burst.
   */
  const unavailableExhausted = new Set();
  // A watch must not subscribe its caller to the reactive folder map while starting a call.
  const restarts = new Map();
  /** Cancels every pending retry timer immediately on `stop()`. */
  const retryCancels = new Set();
  /** The `changed` subscription while running, made with the first snapshot call. */
  let events;
  const rpc = () => host.client.rpc(QuotaRpc);
  function waitForRetry(delayMs, at) {
    if (at !== mount) return Promise.resolve(false);
    return new Promise((resolve) => {
      const cancel = () => {
        clearTimeout(timer);
        retryCancels.delete(cancel);
        resolve(false);
      };
      const timer = setTimeout(() => {
        retryCancels.delete(cancel);
        resolve(at === mount);
      }, delayMs);
      retryCancels.add(cancel);
    });
  }
  async function runWithUnavailableRetry(at, invoke) {
    let initialOptions;
    try {
      initialOptions = quotaCallOptions(host);
    } catch (error) {
      if (at !== mount) return { status: "cancelled" };
      return { status: "error", error };
    }
    const directory = initialOptions.location?.directory ?? "";
    // A changed event can announce the next server before a reconnect signal arrives.
    const generation = restarts.get(directory);
    const allowBurst = !unavailableExhausted.has(directory);
    const maxRetries = allowBurst ? RPC_UNAVAILABLE_RETRY_DELAYS_MS.length : 0;
    for (let attempt = 0; ; attempt += 1) {
      const options =
        attempt === 0
          ? initialOptions
          : {
              ...(initialOptions.location ? { location: initialOptions.location } : {}),
              ...timeoutSignal(RPC_TIMEOUT_MS),
            };
      const { cancelTimeout } = options;
      if (cancelTimeout) retryCancels.add(cancelTimeout);
      try {
        let value;
        try {
          value = await invoke(options);
        } finally {
          if (cancelTimeout) {
            cancelTimeout();
            retryCancels.delete(cancelTimeout);
          }
        }
        if (at !== mount) return { status: "cancelled" };
        unavailableExhausted.delete(directory);
        return { status: "ok", value, directory };
      } catch (error) {
        if (at !== mount) return { status: "cancelled" };
        if (generation !== restarts.get(directory)) return { status: "cancelled" };
        if (!isRpcUnavailable(error)) return { status: "error", error };
        if (attempt >= maxRetries) {
          if (allowBurst) unavailableExhausted.add(directory);
          return { status: "error", error };
        }
        if (unavailableExhausted.has(directory)) return { status: "error", error };
        const continued = await waitForRetry(RPC_UNAVAILABLE_RETRY_DELAYS_MS[attempt], at);
        if (!continued) return { status: "cancelled" };
        if (unavailableExhausted.has(directory)) return { status: "error", error };
      }
    }
  }
  function forgetInactiveSessions() {
    const cutoff = Date.now() - SESSION_VIEW_KEEP_MS;
    const expired = [];
    let recent = 0;
    for (const [id, read] of [...sessionReads].reverse()) {
      if (watched.has(id)) continue;
      recent += 1;
      if (recent <= SESSION_VIEW_KEEP_COUNT || read.atMs > cutoff) continue;
      sessionReads.delete(id);
      sessionCalls.delete(id);
      sessionRevisions.delete(id);
      expired.push(id);
    }
    if (expired.length === 0) return;
    setSessions((all) => {
      const kept = { ...all };
      for (const id of expired) delete kept[id];
      return kept;
    });
  }
  function readSession(sessionID) {
    forgetInactiveSessions();
    if (!sessionID) return undefined;
    const read = sessionReads.get(sessionID) ?? { atMs: Date.now() };
    read.atMs = Date.now();
    sessionReads.delete(sessionID);
    sessionReads.set(sessionID, read);
    return read;
  }
  /** `call` numbers the request a session's part came from. */
  function apply(snapshot, directory, session) {
    unavailableExhausted.delete(directory);
    forgetInactiveSessions();
    const {
      sessionID: snapshotSessionID,
      currentModelProviderIds,
      currentModelRowPrefixes,
      sessionTokens,
      ...shared
    } = snapshot;
    const folder = {
      ...(folders()[directory] ?? { sources: {}, retiredServers: new Set() }),
    };
    if (folder.retiredServers.has(shared.serverId)) return;
    // Revisions compare only within one folder's current server.
    const current = folder.latest;
    if (current && current.serverId !== shared.serverId) {
      restarts.set(directory, (restarts.get(directory) ?? 0) + 1);
      folder.retiredServers.add(current.serverId);
      folder.sources = {};
    }
    const scope = shared.sourceScope ?? "";
    const previous = folder.sources[scope];
    setFolders((all) => ({
      ...all,
      [directory]: {
        ...folder,
        latest:
          !current || current.serverId !== shared.serverId || current.revision < shared.revision
            ? shared
            : current,
        sources:
          !previous || previous.revision < shared.revision
            ? { ...folder.sources, [scope]: shared }
            : folder.sources,
        defaultScope: session && !session.id ? scope : folder.defaultScope,
      },
    }));
    const sessionID = session?.id ?? snapshotSessionID;
    // An old event or a late answer cannot recreate an expired session's records.
    const read = sessionID ? sessionReads.get(sessionID) : undefined;
    if (sessionID && read && (!session || session.read === read)) {
      const newerCall = session && session.call > (sessionCalls.get(sessionID) ?? 0);
      const model = sessionRevisions.get(sessionID);
      const newerModel =
        !model || model.serverId !== shared.serverId || shared.revision > model.revision;
      if (newerCall) sessionCalls.set(sessionID, session.call);
      if (newerModel) {
        sessionRevisions.set(sessionID, { serverId: shared.serverId, revision: shared.revision });
      }
      setSessions((all) => ({
        ...all,
        [sessionID]: {
          ...all[sessionID],
          ...(newerModel
            ? { sourceScope: shared.sourceScope, currentModelProviderIds, currentModelRowPrefixes }
            : {}),
          ...(newerCall ? { sessionTokens } : {}),
        },
      }));
    }
    // Settings are shared; reset notices, like rows, belong only to sources this TUI uses.
    const active = [...watched.keys()].some(
      (id) => sessions()[id] && (sessions()[id].sourceScope ?? "") === scope,
    );
    const requested =
      session?.notices && (!session.id || (sessions()[session.id]?.sourceScope ?? "") === scope);
    onSnapshot(
      requested ||
        active ||
        (globalWatchers > 0 && scope === (folders()[directory]?.defaultScope ?? ""))
        ? snapshot
        : { ...snapshot, resetNotices: [] },
    );
  }
  function subscribe() {
    if (!running || events) return;
    events = new AbortController();
    const signal = events.signal;
    try {
      rpc().events.on(
        "changed",
        (event) => {
          if (signal.aborted) return;
          if (host.acceptsEventFrom && !host.acceptsEventFrom(event.location)) return;
          apply(
            event.data.snapshot,
            event.location?.directory ?? hostLocation(host)?.directory ?? "",
          );
        },
        { signal },
      );
    } catch (error) {
      // The poll still updates every minute.
      reportFailure(error);
    }
  }
  function load(sessionID) {
    // The sidebar and the status line of one session ask together; one call answers both.
    const key = sessionID ?? "";
    if (loading.has(key)) return;
    const read = readSession(sessionID);
    const call = ++calls;
    const at = mount;
    const client = host.client;
    loading.set(key, call);
    subscribe();
    void runWithUnavailableRetry(at, (options) =>
      client.rpc(QuotaRpc).snapshot(sessionID ? { sessionID } : {}, options),
    )
      .then((outcome) => {
        if (at !== mount) return;
        if (outcome.status === "ok") {
          apply(outcome.value.snapshot, outcome.directory, { id: sessionID, call, read });
        } else if (outcome.status === "error") {
          if (host.client === client) onFailure(outcome.error);
          reportFailure(outcome.error);
        }
      })
      .finally(() => {
        if (loading.get(key) === call) loading.delete(key);
      });
  }
  function loadHomeLine() {
    if (loadingHomeLine > 0) return;
    const call = ++calls;
    const at = mount;
    const client = host.client;
    loadingHomeLine = call;
    void runWithUnavailableRetry(at, (options) => client.rpc(QuotaRpc).notices({}, options))
      .then((outcome) => {
        if (at !== mount) return;
        if (outcome.status === "ok") setHomeLine(outcome.value.homeLine);
        else if (outcome.status === "error") reportFailure(outcome.error);
      })
      .finally(() => {
        if (loadingHomeLine === call) loadingHomeLine = 0;
      });
  }
  function snapshot(sessionID, directory = hostLocation(host)?.directory ?? "") {
    const folder = folders()[directory];
    const shared = folder?.latest;
    if (!shared) return undefined;
    const part = sessionID ? sessions()[sessionID] : undefined;
    const read = sessionID ? sessionReads.get(sessionID) : undefined;
    if (sessionID && read) {
      read.atMs = Date.now();
      sessionReads.delete(sessionID);
      sessionReads.set(sessionID, read);
    }
    if (sessionID && !part && shared.sourceScope) return undefined;
    const scope = part
      ? (part.sourceScope ?? "")
      : (folder.defaultScope ?? shared.sourceScope ?? "");
    const source = folder.sources[scope];
    if (!source) return undefined;
    const { sourceScope: _scope, ...common } = shared;
    return {
      ...common,
      providers: source.providers,
      resetNotices: source.resetNotices,
      ...(source.sourceScope ? { sourceScope: source.sourceScope } : {}),
      ...part,
    };
  }
  function poll() {
    forgetInactiveSessions();
    if (globalWatchers > 0) load();
    if (homeWatchers > 0) loadHomeLine();
  }
  /** Watched sessions only: the quota and Home line keep the minute poll. */
  function pollSessions() {
    for (const sessionID of watched.keys()) load(sessionID);
  }
  return {
    snapshot,
    homeLine,
    watch(sessionID) {
      if (!sessionID) {
        globalWatchers += 1;
        load();
        return () => {
          globalWatchers -= 1;
        };
      }
      watched.set(sessionID, (watched.get(sessionID) ?? 0) + 1);
      load(sessionID);
      return () => {
        const count = (watched.get(sessionID) ?? 1) - 1;
        if (count > 0) watched.set(sessionID, count);
        else watched.delete(sessionID);
      };
    },
    watchHome() {
      homeWatchers += 1;
      loadHomeLine();
      return () => {
        homeWatchers -= 1;
      };
    },
    async refresh(reason, sessionID) {
      const read = readSession(sessionID);
      const call = ++calls;
      const at = mount;
      const client = host.client;
      const input = sessionID ? { reason, sessionID } : { reason };
      subscribe();
      const outcome = await runWithUnavailableRetry(at, (options) =>
        client.rpc(QuotaRpc).refresh(input, options),
      );
      if (at !== mount || outcome.status === "cancelled") return undefined;
      if (outcome.status === "error") {
        if (host.client === client) onFailure(outcome.error);
        reportFailure(outcome.error);
        return undefined;
      }
      apply(outcome.value.snapshot, outcome.directory, {
        id: sessionID,
        call,
        notices: true,
        read,
      });
      return snapshot(sessionID, outcome.directory);
    },
    start() {
      running = true;
      // After a reconnect, the surfaces already on screen ask again at once.
      poll();
      pollSessions();
      const timer = setInterval(poll, POLL_INTERVAL_MS);
      const sessionTimer = setInterval(pollSessions, SESSION_POLL_INTERVAL_MS);
      let stopped = false;
      return () => {
        if (stopped) return;
        stopped = true;
        running = false;
        mount += 1;
        for (const cancel of retryCancels) cancel();
        retryCancels.clear();
        unavailableExhausted.clear();
        loading.clear();
        loadingHomeLine = 0;
        events?.abort();
        events = undefined;
        clearInterval(timer);
        clearInterval(sessionTimer);
      };
    },
  };
}
//# sourceMappingURL=quota-client.js.map
