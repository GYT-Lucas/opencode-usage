// src/lib/calendar-date.ts
var DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
function daysInMonth(year, month) {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}
/** The day `text` names, or null when it is not a real "YYYY-MM-DD" day. */
function parseCalendarDate(text) {
  if (typeof text !== "string") return null;
  const match = DATE_PATTERN.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return {
    year,
    month,
    day,
  };
}
// src/lib/json-guards.ts
/** Small guards for reading untyped JSON (API replies, config files, stored logins). */
/** A non-null object that is not an array. */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
// src/rpc.ts
var QUOTA_RPC_ID = "slkiser.opencode-quota";
/** An absolute path of a quota settings file: `…/opencode-quota/settings.jsonc`. */
function isSettingsFilePath(path) {
  return (
    typeof path === "string" &&
    /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(path) &&
    /[\\/]opencode-quota[\\/]settings\.jsonc$/.test(path)
  );
}
/**
 * A Standard Schema that runs `check` and passes the value through unchanged. OpenCode
 * validates every input and output with it. `types` only carries T for TypeScript.
 */
function schema(check) {
  return {
    "~standard": {
      version: 1,
      vendor: "opencode-quota",
      validate: (value) => {
        const issue = check(value);
        return issue ? { issues: [{ message: issue }] } : { value };
      },
    },
  };
}
/**
 * A Standard Schema for a method input. OpenCode's RPC route takes the input as optional, so a
 * caller that passes nothing sends no input and the plugin is asked with `undefined`: that is
 * an empty object here, not a bad request. `null` stays refused.
 */
function inputSchema(check) {
  return {
    "~standard": {
      version: 1,
      vendor: "opencode-quota",
      validate: (value) => {
        const input = value === void 0 ? {} : value;
        const issue = check(input);
        return issue ? { issues: [{ message: issue }] } : { value: input };
      },
    },
  };
}
/** The same for event data, which OpenCode requires to be an object. */
function eventSchema(check) {
  return {
    "~standard": {
      version: 1,
      vendor: "opencode-quota",
      validate: (value) => {
        const issue = check(value);
        return issue ? { issues: [{ message: issue }] } : { value };
      },
    },
  };
}
function checkObjectInput(value) {
  return isRecord(value) ? null : "input must be an object";
}
function checkSessionInput(value) {
  return isRecord(value) ? checkOptionalString(value, "sessionID") : "input must be an object";
}
function checkOptionalString(input, field) {
  return input[field] === void 0 || typeof input[field] === "string"
    ? null
    : `${field} must be a string`;
}
function checkOptionalStringList(input, field) {
  const value = input[field];
  return value === void 0 ||
    (Array.isArray(value) && value.every((item) => typeof item === "string"))
    ? null
    : `${field} must be a list of strings`;
}
function checkSnapshotOutput(value) {
  return isRecord(value) && isRecord(value.snapshot) ? null : "output must carry a snapshot";
}
var REFRESH_REASONS = ["poll", "turn", "manual"];
var USAGE_RANGE_NEEDS = {
  today: "nothing",
  "24h": "nothing",
  "7d": "nothing",
  "30d": "nothing",
  "90d": "nothing",
  all: "nothing",
  session: "sessionID",
  between: "dates",
};
function checkUsageInput(value) {
  if (!isRecord(value)) return "input must be an object";
  const range = value.range;
  if (typeof range !== "string" || !Object.hasOwn(USAGE_RANGE_NEEDS, range))
    return `range must be one of ${Object.keys(USAGE_RANGE_NEEDS).join(", ")}`;
  const typeIssue =
    checkOptionalString(value, "sessionID") ??
    checkOptionalString(value, "from") ??
    checkOptionalString(value, "to") ??
    (value.subagents === void 0 || typeof value.subagents === "boolean"
      ? null
      : "subagents must be a boolean");
  if (typeIssue) return typeIssue;
  const needs = USAGE_RANGE_NEEDS[range];
  if (needs === "sessionID" && !value.sessionID) return `sessionID is required for range ${range}`;
  if (needs !== "dates") return null;
  for (const field of ["from", "to"])
    if (!parseCalendarDate(value[field])) return `${field} must be a date like 2026-01-31`;
  return value.from > value.to ? "to must not be before from" : null;
}
var QuotaRpc = {
  id: QUOTA_RPC_ID,
  events: { changed: { schema: eventSchema(checkSnapshotOutput) } },
  methods: {
    snapshot: {
      input: inputSchema(checkSessionInput),
      output: schema(checkSnapshotOutput),
    },
    refresh: {
      input: inputSchema((value) => {
        if (!isRecord(value)) return "input must be an object";
        if (!REFRESH_REASONS.includes(value.reason))
          return `reason must be one of ${REFRESH_REASONS.join(", ")}`;
        return (
          checkOptionalStringList(value, "providerIds") ?? checkOptionalString(value, "sessionID")
        );
      }),
      output: schema(checkSnapshotOutput),
    },
    notices: {
      input: inputSchema(checkObjectInput),
      output: schema((value) =>
        isRecord(value) && typeof value.homeLine === "string"
          ? null
          : "output must carry a homeLine string",
      ),
    },
    noticeList: {
      input: inputSchema(checkObjectInput),
      output: schema((value) =>
        isRecord(value) && Array.isArray(value.notices) ? null : "output must carry notices",
      ),
    },
    status: {
      input: inputSchema(checkSessionInput),
      output: schema((value) =>
        isRecord(value) && typeof value.text === "string" ? null : "output must carry a text",
      ),
    },
    usage: {
      input: inputSchema(checkUsageInput),
      output: schema((value) =>
        isRecord(value) && isRecord(value.report) ? null : "output must carry a report",
      ),
    },
    downloadPrices: {
      input: inputSchema(checkObjectInput),
      output: schema((value) =>
        isRecord(value) && typeof value.ok === "boolean" && typeof value.message === "string"
          ? null
          : "output must carry ok and a message",
      ),
    },
    settings: {
      input: inputSchema(checkObjectInput),
      output: schema((value) =>
        isRecord(value) &&
        isRecord(value.values) &&
        Array.isArray(value.fromFile) &&
        Array.isArray(value.providers) &&
        Array.isArray(value.custom)
          ? null
          : "output must carry values, fromFile, providers and custom",
      ),
    },
    saveSettings: {
      input: inputSchema((value) => {
        if (!isRecord(value) || !isRecord(value.patch)) return "input must carry a patch object";
        const switches = value.customEnabled;
        if (switches === void 0) return null;
        return isRecord(switches) &&
          Object.values(switches).every(
            (item) =>
              isRecord(item) &&
              typeof item.enabled === "boolean" &&
              typeof item.fingerprint === "string",
          )
          ? null
          : "customEnabled must map provider ids to { enabled, fingerprint }";
      }),
      output: schema((value) =>
        isRecord(value) && typeof value.ok === "boolean" && Array.isArray(value.issues)
          ? null
          : "output must carry ok and issues",
      ),
    },
    settingsSchema: {
      input: inputSchema(checkObjectInput),
      output: schema((value) =>
        isRecord(value) &&
        isRecord(value.rules) &&
        Object.values(value.rules).every(
          (rule) => isRecord(rule) && typeof rule.kind === "string",
        ) &&
        isSettingsFilePath(value.path)
          ? null
          : "output must carry rules and a path",
      ),
    },
  },
};
// src/client/quota-client.ts
var POLL_INTERVAL_MS = 6e4;
var RPC_TIMEOUT_MS = 6e4;
/**
 * Short bounded backoff when OpenCode answers `rpc.unavailable` while a newly booted or
 * hourly-evicted Location is still registering the server plugin's RPC methods.
 */
var RPC_UNAVAILABLE_RETRY_DELAYS_MS = [300, 700, 1500];
/** Expire old sessions outside the most recently read unwatched sessions; always keep watched ones. */
var SESSION_VIEW_KEEP_MS = 3e5;
var SESSION_VIEW_KEEP_COUNT = 20;
function hostLocation(host) {
  return host.location ?? host.data.location?.default();
}
function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function")
    return { signal: AbortSignal.timeout(ms) };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const cancelTimeout = () => clearTimeout(timer);
  controller.signal.addEventListener("abort", cancelTimeout, { once: true });
  return {
    signal: controller.signal,
    cancelTimeout,
  };
}
/**
 * Each call names the TUI's folder, so the server uses that folder's settings, and gives up
 * after a minute. The RPC client itself is made per call, never during setup.
 */
function quotaCallOptions(host) {
  const location = hostLocation(host);
  if (location)
    return {
      location,
      ...timeoutSignal(RPC_TIMEOUT_MS),
    };
  if (host.locationOptional) return timeoutSignal(RPC_TIMEOUT_MS);
  throw new Error("OpenCode gave the TUI no location");
}
/** RPC calls reject with a plain `{ type, message }` object, not an Error. */
function rpcErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error)
    return String(error.message);
  return String(error);
}
/** True when OpenCode answered `rpc.unavailable` (no server plugin registered the quota RPC). */
function isRpcUnavailable(error) {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "rpc.unavailable"
  );
}
function reportFailure(error) {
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
function createQuotaClient(createSignal, host, onSnapshot = () => {}, onFailure = () => {}) {
  const [folders, setFolders] = createSignal({});
  const [sessions, setSessions] = createSignal({});
  const [homeLine, setHomeLine] = createSignal("");
  /** Sessions on screen, with how many surfaces show each. */
  const watched = /* @__PURE__ */ new Map();
  /** Surfaces on screen without a session (the status line on Home). */
  let globalWatchers = 0;
  let homeWatchers = 0;
  let running = false;
  /** Numbers every call; session token totals come only from a later call than the last one. */
  let calls = 0;
  const sessionCalls = /* @__PURE__ */ new Map();
  const sessionRevisions = /* @__PURE__ */ new Map();
  /** Least recently read first, including reads in the same millisecond. */
  const sessionReads = /* @__PURE__ */ new Map();
  /** Bumped when the TUI stops: answers to calls made before then are dropped. */
  let mount = 0;
  /** Snapshot calls on their way, by session ("" for none), with their call numbers. */
  const loading = /* @__PURE__ */ new Map();
  /** In-flight `notices` call number (0 when idle), keeping retries single-flight. */
  let loadingHomeLine = 0;
  /**
   * Directories where a full `rpc.unavailable` retry burst already exhausted since mount or the
   * last successful call. Subsequent polls probe once until a call succeeds and re-arms the burst.
   */
  const unavailableExhausted = /* @__PURE__ */ new Set();
  const restarts = /* @__PURE__ */ new Map();
  /** Cancels every pending retry timer immediately on `stop()`. */
  const retryCancels = /* @__PURE__ */ new Set();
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
      return {
        status: "error",
        error,
      };
    }
    const directory = initialOptions.location?.directory ?? "";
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
        return {
          status: "ok",
          value,
          directory,
        };
      } catch (error) {
        if (at !== mount) return { status: "cancelled" };
        if (generation !== restarts.get(directory)) return { status: "cancelled" };
        if (!isRpcUnavailable(error))
          return {
            status: "error",
            error,
          };
        if (attempt >= maxRetries) {
          if (allowBurst) unavailableExhausted.add(directory);
          return {
            status: "error",
            error,
          };
        }
        if (unavailableExhausted.has(directory))
          return {
            status: "error",
            error,
          };
        if (!(await waitForRetry(RPC_UNAVAILABLE_RETRY_DELAYS_MS[attempt], at)))
          return { status: "cancelled" };
        if (unavailableExhausted.has(directory))
          return {
            status: "error",
            error,
          };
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
    if (!sessionID) return void 0;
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
      ...(folders()[directory] ?? {
        sources: {},
        retiredServers: /* @__PURE__ */ new Set(),
      }),
    };
    if (folder.retiredServers.has(shared.serverId)) return;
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
            ? {
                ...folder.sources,
                [scope]: shared,
              }
            : folder.sources,
        defaultScope: session && !session.id ? scope : folder.defaultScope,
      },
    }));
    const sessionID = session?.id ?? snapshotSessionID;
    const read = sessionID ? sessionReads.get(sessionID) : void 0;
    if (sessionID && read && (!session || session.read === read)) {
      const newerCall = session && session.call > (sessionCalls.get(sessionID) ?? 0);
      const model = sessionRevisions.get(sessionID);
      const newerModel =
        !model || model.serverId !== shared.serverId || shared.revision > model.revision;
      if (newerCall) sessionCalls.set(sessionID, session.call);
      if (newerModel)
        sessionRevisions.set(sessionID, {
          serverId: shared.serverId,
          revision: shared.revision,
        });
      setSessions((all) => ({
        ...all,
        [sessionID]: {
          ...all[sessionID],
          ...(newerModel
            ? {
                sourceScope: shared.sourceScope,
                currentModelProviderIds,
                currentModelRowPrefixes,
              }
            : {}),
          ...(newerCall ? { sessionTokens } : {}),
        },
      }));
    }
    const active = [...watched.keys()].some(
      (id) => sessions()[id] && (sessions()[id].sourceScope ?? "") === scope,
    );
    onSnapshot(
      (session?.notices &&
        (!session.id || (sessions()[session.id]?.sourceScope ?? "") === scope)) ||
        active ||
        (globalWatchers > 0 && scope === (folders()[directory]?.defaultScope ?? ""))
        ? snapshot
        : {
            ...snapshot,
            resetNotices: [],
          },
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
      reportFailure(error);
    }
  }
  function load(sessionID) {
    const key = sessionID ?? "";
    if (loading.has(key)) return;
    const read = readSession(sessionID);
    const call = ++calls;
    const at = mount;
    const client = host.client;
    loading.set(key, call);
    subscribe();
    runWithUnavailableRetry(at, (options) =>
      client.rpc(QuotaRpc).snapshot(sessionID ? { sessionID } : {}, options),
    )
      .then((outcome) => {
        if (at !== mount) return;
        if (outcome.status === "ok")
          apply(outcome.value.snapshot, outcome.directory, {
            id: sessionID,
            call,
            read,
          });
        else if (outcome.status === "error") {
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
    runWithUnavailableRetry(at, (options) => client.rpc(QuotaRpc).notices({}, options))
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
    if (!shared) return void 0;
    const part = sessionID ? sessions()[sessionID] : void 0;
    const read = sessionID ? sessionReads.get(sessionID) : void 0;
    if (sessionID && read) {
      read.atMs = Date.now();
      sessionReads.delete(sessionID);
      sessionReads.set(sessionID, read);
    }
    if (sessionID && !part && shared.sourceScope) return void 0;
    const scope = part
      ? (part.sourceScope ?? "")
      : (folder.defaultScope ?? shared.sourceScope ?? "");
    const source = folder.sources[scope];
    if (!source) return void 0;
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
    for (const sessionID of watched.keys()) load(sessionID);
    if (homeWatchers > 0) loadHomeLine();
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
      const input = sessionID
        ? {
            reason,
            sessionID,
          }
        : { reason };
      subscribe();
      const outcome = await runWithUnavailableRetry(at, (options) =>
        client.rpc(QuotaRpc).refresh(input, options),
      );
      if (at !== mount || outcome.status === "cancelled") return void 0;
      if (outcome.status === "error") {
        if (host.client === client) onFailure(outcome.error);
        reportFailure(outcome.error);
        return;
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
      poll();
      const timer = setInterval(poll, POLL_INTERVAL_MS);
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
        events = void 0;
        clearInterval(timer);
      };
    },
  };
}
// src/client/gui-bridge.ts
var CLIENT_CHECK_MS = 5e3;
function failureOf(error) {
  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "rpc.unavailable") return { kind: "unavailable" };
  }
  return {
    kind: "error",
    message: rpcErrorMessage(error),
  };
}
function createGuiQuota(createSignal, host) {
  /** By folder ("" for none). */
  const folders = /* @__PURE__ */ new Map();
  /** Changes when a folder is added or forgotten: a read of the map runs again. */
  const [foldersChanged, setFoldersChanged] = createSignal(0);
  const changeFolders = () => setFoldersChanged((count) => count + 1);
  /** The folder's entry, without adding one; a reactive read. */
  const folderIn = (directory) => {
    foldersChanged();
    return folders.get(directory ?? "");
  };
  function hostFor(directory) {
    return directory
      ? {
          location: { directory },
          data: {},
          locationOptional: true,
        }
      : {
          data: {},
          locationOptional: true,
        };
  }
  function folderFor(directory) {
    const key = directory ?? "";
    const existing = folders.get(key);
    if (existing) return existing;
    const clientHost = {
      ...hostFor(directory),
      get client() {
        return host.client();
      },
      acceptsEventFrom: (location) => directory !== void 0 && location?.directory === directory,
    };
    const [failure, setFailure] = createSignal(void 0);
    const folder = {
      quota: createQuotaClient(
        createSignal,
        clientHost,
        (snapshot) => {
          setFailure(void 0);
          host.onSnapshot?.(snapshot, directory);
        },
        (error) => setFailure(failureOf(error)),
      ),
      failure,
      watchers: 0,
    };
    folders.set(key, folder);
    changeFolders();
    return folder;
  }
  /** Forgets the folder once the current update ends, unless something watches it by then. */
  function forgetLater(key, folder) {
    Promise.resolve().then(() => {
      if (folder.watchers > 0 || folders.get(key) !== folder) return;
      folders.delete(key);
      changeFolders();
    });
  }
  function start(folder) {
    const client = host.client();
    const stopQuota = folder.quota.start();
    const check = setInterval(() => {
      if (host.client() === client) return;
      stop(folder);
      start(folder);
    }, CLIENT_CHECK_MS);
    folder.stop = () => {
      clearInterval(check);
      stopQuota();
    };
  }
  function stop(folder) {
    folder.stop?.();
    folder.stop = void 0;
  }
  const rpc = () => host.client().rpc(QuotaRpc);
  async function call(invoke, location = hostFor(host.directory())) {
    const options = quotaCallOptions(location);
    try {
      return await invoke(options);
    } finally {
      options.cancelTimeout?.();
    }
  }
  return {
    snapshot: (directory, sessionID) => folderIn(directory)?.quota.snapshot(sessionID),
    failure: (directory) => folderIn(directory)?.failure(),
    watch(directory, sessionID) {
      const key = directory ?? "";
      const folder = folderFor(directory);
      folder.watchers += 1;
      if (folder.watchers === 1) start(folder);
      const unwatchQuota = folder.quota.watch(sessionID);
      let unwatched = false;
      return () => {
        if (unwatched) return;
        unwatched = true;
        unwatchQuota();
        folder.watchers -= 1;
        if (folder.watchers > 0) return;
        stop(folder);
        forgetLater(key, folder);
      };
    },
    async refresh(directory, sessionID, reason = "manual") {
      await folderFor(directory).quota.refresh(reason, sessionID);
    },
    usage: async (query, directory) =>
      (await call((options) => rpc().usage(query, options), hostFor(directory))).report,
    downloadPrices: () => call((options) => rpc().downloadPrices({}, options)),
    settings: () => call((options) => rpc().settings({}, options)),
    saveSettings: (input) => call((options) => rpc().saveSettings(input, options)),
    settingsSchema: () => call((options) => rpc().settingsSchema({}, options)),
    status: async (sessionID) =>
      (await call((options) => rpc().status(sessionID ? { sessionID } : {}, options))).text,
    notices: async () => (await call((options) => rpc().noticeList({}, options))).notices,
  };
}
// src/gui/i18n.ts
/**
 * The GUI part's English words, by key. Numbers, money, percents, reset times, pace words and
 * provider errors come from the shared formatters in `../view/`, the same words the TUI shows; so
 * do the lines of the bottom strip and the toasts' text.
 */
var en = {
  "command.quota": "配额",
  "command.quota.description": "来自 OpenCode 用量的配额限额、Token 与 API 成本",
  "window.title": "OpenCode 用量",
  "window.loading": "正在向服务器查询配额…",
  "window.unavailable": "此服务器未加载 OpenCode 用量的服务端插件。",
  "window.offline": "该服务器已离线,重新连接后配额将恢复显示。",
  "window.error": "无法加载配额:{{message}}",
  "window.refresh": "立即检查服务商",
  "provider.all": "全部服务商",
  "provider.filter": "服务商",
  "scope.label": "统计哪些会话",
  "scope.all": "全部会话",
  "scope.session": "当前会话",
  "scope.tree": "当前会话 + 子代理",
  "scope.needsSession": "打开一个会话即可只统计它的 Token。",
  "range.today": "今天",
  "range.24h": "过去 24 小时",
  "range.7d": "7 天",
  "range.30d": "30 天",
  "range.90d": "90 天",
  "range.all": "全部",
  "range.between": "自定义区间…",
  "range.wholeSession": "整个会话",
  "range.from": "从",
  "range.to": "至",
  "range.badDates": "请选择两个日期,且第一个日期不得晚于第二个。",
  "view.cost": "成本",
  "view.tokens": "Token",
  "view.limits": "限额",
  "limits.none": "没有已启用并登录的服务商。",
  "limits.current": "提供当前模型",
  "limits.resetsIn": "{{time}} 后重置",
  "limits.noReset": "无重置时间",
  "limits.evenUse": "均匀使用:{{percent}}",
  "limits.session": "当前会话",
  "limits.sessionTree": "当前会话 + 子代理",
  "limits.input": "输入",
  "limits.cached": "缓存",
  "limits.output": "输出",
  "legend.good": "余量充裕",
  "legend.below": "低于 {{percent}}",
  "legend.above": "高于 {{percent}}",
  "legend.warning": "所剩不多({{limit}})",
  "legend.low": "即将耗尽({{limit}})",
  "legend.warningPace": "所剩不多({{limit}},或比均匀使用最多快 5 个百分点)",
  "legend.lowPace": "即将耗尽({{limit}},或比这更快)",
  "legend.evenUse": "均匀使用到此刻应处的位置",
  "usage.loading": "正在读取 OpenCode 历史…",
  "usage.error": "无法加载用量:{{message}}",
  "usage.empty": "该时间范围内未使用 Token。",
  "usage.sessions.one": "{{count}} 个会话",
  "usage.sessions.other": "{{count}} 个会话",
  "usage.apiEstimate": "API 估算",
  "usage.processed": "已处理 Token",
  "usage.costShare": "占成本 {{share}} · {{tokens}} Token",
  "usage.tokenShare": "占 Token {{share}} · {{cost}}",
  "usage.noPrice": "无定价",
  "usage.dailyCost": "每日成本",
  "usage.dailyTokens": "每日 Token",
  "usage.chartNeedsDays": "图表需要至少两天的数据。",
  "usage.total": "合计",
  "usage.totals": "合计",
  "usage.processedTokens": "已处理 Token",
  "usage.requests": "请求数",
  "usage.cachedInput": "缓存输入",
  "usage.uncachedInput": "非缓存输入",
  "usage.output": "输出",
  "usage.cacheSavings": "缓存节省",
  "usage.costByType": "按类型列成本",
  "usage.tokensByType": "按类型列 Token",
  "usage.type.input": "输入",
  "usage.type.cacheRead": "缓存读取",
  "usage.type.cacheWrite": "缓存写入",
  "usage.type.output": "输出",
  "usage.breakdown": "明细",
  "usage.by.model": "模型",
  "usage.by.provider": "服务商",
  "usage.by.day": "按天",
  "usage.column.share": "占比",
  "usage.column.cache": "缓存命中",
  "usage.unpriced": "{{share}} 的 Token 没有定价,不计入成本。",
  "model.share": "{{provider}} · {{what}}占比 {{share}}",
  "model.cost": "成本",
  "model.tokens": "Token",
  "model.perMillion": "每 1M Token 成本",
  "model.cacheHit": "缓存命中",
  "model.close": "关闭",
  "model.what.cost": "成本",
  "model.what.tokens": "Token",
  "panel.tab": "配额",
  "panel.title": "配额",
  "panel.titleWord": "配额 {{word}}",
  "panel.folded": "配额({{providers}})",
  "panel.foldedErrors": "配额({{providers}},{{errors}})",
  "panel.providers.one": "{{count}} 个服务商",
  "panel.providers.other": "{{count}} 个服务商",
  "panel.errors.one": "{{count}} 个错误",
  "panel.errors.other": "{{count}} 个错误",
  "panel.loading": "正在加载配额…",
  "panel.notChecked": "尚未检查",
  "panel.session": "会话",
  "titlebar.more": "{{text}} +{{count}}",
  "titlebar.title": "配额:{{text}}。点击打开用量窗口。",
  "composer.title": "当前模型的配额。点击打开用量窗口。",
  "strip.previous": "上一批服务商",
  "strip.next": "更多服务商",
  "menu.sessionUsage": "本会话的配额用量",
  "toast.title": "配额",
  "toast.resetTitle": "配额已恢复",
  "settings.title": "配额",
  "settings.search": "搜索设置…(/)",
  "settings.search.clear": "清除搜索",
  "settings.search.one": "1 个匹配",
  "settings.search.other": "{{count}} 个匹配",
  "settings.search.none": "没有匹配的设置",
  "settings.search.empty": "换个名称、选项或键试试。",
  "settings.loading": "正在加载设置…",
  "settings.unavailable": "配额的服务端插件未加载。",
  "settings.error": "无法加载设置:{{message}}",
  "settings.intro": "保存于 settings.jsonc。",
  "settings.unsaved.none": "无更改",
  "settings.unsaved.one": "{{count}} 项未保存的更改",
  "settings.unsaved.other": "{{count}} 项未保存的更改",
  "settings.save": "保存",
  "settings.saved": "已保存",
  "settings.discard": "放弃",
  "settings.discard.title": "放弃更改?",
  "settings.discard.description": "从 settings.jsonc 恢复设置。",
  "settings.saveFailed": "保存失败:{{message}}",
  "settings.resetSection": "重置本节",
  "settings.tuiOnly": "仅终端版",
  "settings.tuiName": "终端版:{{name}}",
  "settings.savesAtOnce": "立即保存",
  "settings.range.between": "{{min}}–{{max}}",
  "settings.range.above": "高于 {{min}}",
  "settings.range.atLeast": "至少 {{min}}",
  "settings.invalid": "无效值。",
  "settings.fixed": "固定",
  "settings.custom": "自定义…",
  "settings.sub.bars": "进度条",
  "settings.sub.names": "名称",
  "settings.sub.numbers": "数字与时间",
  "settings.sub.strip": "状态条",
  "section.places": "配额显示位置",
  "section.places.description": "显示或隐藏各个界面。",
  "section.sidebar": "侧面板",
  "section.sidebar.description": "服务商限额与重置时间。",
  "section.sidebar.tui": "侧栏",
  "section.collapsed": "标题栏胶囊",
  "section.collapsed.description": "点击打开用量。",
  "section.collapsed.tui": "折叠态",
  "section.statusLine": "状态行",
  "section.statusLine.description": "底部状态条与输入框胶囊。",
  "section.statusLine.tui": "状态行",
  "section.toast": "浮动提示",
  "section.toast.description": "时机与布局。",
  "section.toast.tui": "浮动提示",
  "section.colors": "颜色",
  "section.colors.description": "默认跟随 OpenCode 主题。",
  "section.layout": "布局",
  "section.layout.description": "进度条与间距。",
  "section.words": "文字",
  "section.words.description": "对所有位置生效。",
  "section.providers": "服务商",
  "section.providers.description": "已登录的服务商默认检查。",
  "section.checking": "检查与定价",
  "section.checking.description": "刷新间隔与 Token 定价。",
  "section.plugin": "插件",
  "section.plugin.description": "开关立即保存。",
  "section.plugin.tui": "插件标签页",
  "section.file": "仅可在文件中设置",
  "section.file.description": "直接编辑 settings.jsonc。",
  "section.opencode": "由 OpenCode 管理",
  "section.opencode.description": "由 OpenCode 保存,而非 settings.jsonc。",
  "setting.sidebar.show": "配额侧面板",
  "setting.sidebar.show.description": "每个会话中的配额标签页。",
  "setting.collapsed.show": "标题栏胶囊",
  "setting.collapsed.show.description": "每个服务商一行。",
  "setting.statusLine.show": "会话状态行",
  "setting.statusLine.show.description": "控制会话中的底部状态条与输入框胶囊。",
  "setting.toast.show": "浮动提示",
  "setting.toast.show.description": "在回复、压缩或失败后显示。",
  "setting.sidebar.sessionTokens": "会话 Token 行",
  "setting.sidebar.sessionTokens.description": "显示在服务商下方。",
  "setting.sidebar.showPlan": "显示订阅套餐",
  "setting.sidebar.showPlan.description": "显示在账户别名之后,如 Work(Plus)。限额标签页始终显示。",
  "setting.sidebar.runsOut": "耗尽时间…",
  "setting.sidebar.runsOut.description": "当消耗速度早于重置耗尽时,显示在该行下方。",
  "setting.collapsed.runsOut": "耗尽时间…",
  "setting.collapsed.runsOut.description": "当消耗速度早于重置耗尽时,显示在该服务商下方。",
  "setting.statusLine.strip": "底部状态条",
  "setting.statusLine.strip.description": "仅桌面端。启用后在会话和主页显示状态条。",
  "setting.statusLine.withSidePanel": "显示在侧面板旁",
  "setting.statusLine.withSidePanel.description": "仅桌面端。配额标签页打开时保持状态条可见。",
  "setting.statusLine.composerPill": "消息框上方胶囊",
  "setting.statusLine.composerPill.description": "仅桌面端。在消息框上方显示当前模型的限额。",
  "setting.statusLine.home": "在主页显示",
  "setting.statusLine.home.description": "打开会话之前显示。",
  "setting.statusLine.detail": "显示内容",
  "setting.statusLine.detail.description": "每个服务商的详细程度。",
  "setting.statusLine.showPlan": "显示订阅套餐",
  "setting.statusLine.showPlan.description":
    "显示在账户别名之后,如 Work(Plus)。限额标签页始终显示。",
  "setting.statusLine.runsOut": "耗尽时间…",
  "setting.statusLine.runsOut.description": "当消耗速度早于重置耗尽时,显示在该服务商之后。",
  "setting.statusLine.width": "宽度",
  "setting.statusLine.width.description": "最大列数(0 = 全宽)。",
  "setting.statusLine.autoScrollSeconds": "自动滚动",
  "setting.statusLine.autoScrollSeconds.description": "溢出时每隔多少秒滚动一步(0 = 关闭)。",
  "setting.toast.afterReply": "每次回复后",
  "setting.toast.afterQuestion": "向你提问后",
  "setting.toast.afterQuestion.description": "当 AI 需要你输入时。",
  "setting.toast.afterCompaction": "压缩后",
  "setting.toast.afterCompaction.description": "当 OpenCode 精简聊天历史时。",
  "setting.toast.whenAllFail": "所有服务商失败时",
  "setting.toast.resetNotice": "限额重置时",
  "setting.toast.resetNotice.description": "仅针对你用过的限额。",
  "setting.toast.layout": "布局",
  "setting.toast.layout.description": "分组:每行 1 行文字。详细:每行 2 行。",
  "setting.toast.seconds": "停留时长",
  "setting.toast.seconds.description": "单位为秒。",
  "setting.toast.sessionTokens": "会话 Token 行",
  "setting.toast.runsOut": "耗尽时间…",
  "setting.toast.runsOut.description": "当消耗速度早于重置耗尽时,显示在该行之后。",
  "setting.colors.good": "余量充裕",
  "setting.colors.warning": "所剩不多",
  "setting.colors.low": "即将耗尽",
  "setting.colors.empty": "进度条已用部分",
  "setting.colors.title": "面板标题",
  "setting.colors.provider": "服务商名称",
  "setting.colors.account": "账户(Pro 等)",
  "setting.colors.label": "行标签",
  "setting.colors.percent": "百分比数字",
  "setting.colors.reset": "重置时间",
  "setting.colors.value": "余额及其他文字",
  "setting.colors.error": "错误",
  "setting.colors.statusName": "状态条上的服务商名称",
  "setting.colors.separator": "分隔符",
  "setting.colors.arrows": "‹ +N › 箭头",
  "setting.colors.levelBy": "进度条颜色依据",
  "setting.colors.levelBy.description": "剩余百分比,或相对均匀使用的速度。",
  "setting.colors.warningBelow": "“所剩不多”低于",
  "setting.colors.lowBelow": "“即将耗尽”低于",
  "setting.layout.bar": "进度条样式",
  "setting.layout.barWidth": "进度条宽度",
  "setting.layout.barWidth.description": "填满空间或固定列数。",
  "setting.layout.evenUse": "均匀使用标记",
  "setting.layout.evenUse.description": "在进度条中标记匀速消耗的位置。",
  "setting.layout.indent": "行缩进",
  "setting.layout.indent.description": "每行前的空格数。",
  "setting.layout.labelWidth": "标签宽度",
  "setting.layout.labelWidth.description": "每行名称的最大字符数。",
  "setting.layout.providerGap": "服务商间距",
  "setting.layout.providerGap.description": "侧面板中的空行数。",
  "setting.layout.separator": "分隔符",
  "setting.layout.separator.description": "状态条上服务商之间的分隔符。",
  "setting.words.percent": "百分比及其进度条",
  "setting.words.percent.description": "同时决定进度条方向、均匀使用标记和面板标题。",
  "setting.words.reset": "重置时间",
  "setting.words.reset.description": "终端版限额标签页始终显示精确时间。",
  "setting.words.resetDecimals": "小数位",
  "setting.words.resetDecimals.description": "仅对小数重置样式生效。",
  "setting.words.rowNames": "行名称",
  "setting.words.rowNames.description": "自定义行名称保持不变。",
  "setting.words.detail": "额外行",
  "setting.words.detail.description": "包含代码审查与额外用量行。",
  "setting.words.onlyCurrentModel": "仅显示当前模型的服务商",
  "setting.words.customProviderPrefix": "自定义服务商前缀",
  "setting.words.customProviderPrefix.description":
    "出现多个自定义来源时显示“自定义服务商(…)”。关闭后仅在有名称冲突或部分错误时显示。",
  "setting.words.sessionTokens": "会话 Token 数",
  "setting.providers.cursor.plan": "Cursor 套餐",
  "setting.providers.cursor.plan.description": "以百分比显示包含的 API 额度。",
  "setting.providers.cursor.includedApiUsd": "Cursor 包含的 API 额度",
  "setting.providers.cursor.includedApiUsd.description": "月度美元额度。留空则使用套餐额度。",
  "setting.providers.cursor.billingCycleStartDay": "Cursor 账单日",
  "setting.providers.cursor.billingCycleStartDay.description": "续费日为 1–28 号。留空则按自然月。",
  "setting.providers.opencode.monthlyLimitUsd": "OpenCode Zen 月度预算",
  "setting.providers.opencode.monthlyLimitUsd.description":
    "月度美元额度。留空则使用 Console 预算。",
  "setting.providers.openai.codexCliSource": "OpenAI Codex CLI 配额",
  "setting.providers.openai.resetCredits": "OpenAI 速率限制手动重置",
  "setting.providers.openai.resetCredits.description":
    "显示可用的手动重置次数。仍有重置次数时检查过期日期。",
  "setting.providers.openai.codexCliSource.description":
    "读取 Codex CLI 的 ChatGPT 登录。存在多个 OpenAI 登录时需要账户匹配。",
  "setting.providers.checking.minIntervalMs": "检查新数据",
  "setting.providers.checking.minIntervalMs.description": "两次检查之间的最短间隔。",
  "setting.providers.checking.requestTimeoutMs": "慢服务商:放弃等待",
  "setting.providers.checking.requestTimeoutMs.description": "每个服务商的时间上限。",
  "setting.providers.checking.waitForQuotaReset": "模型触顶时等待重置",
  "setting.providers.checking.waitForQuotaReset.description":
    "等待到重置后 1 分钟(最长 5 小时),否则按常规重试。",
  "setting.providers.pricing.source": "定价来源",
  "setting.providers.pricing.source.description": "用于 Token 成本估算。",
  "setting.providers.pricing.autoRefreshDays": "下载新定价",
  "setting.providers.pricing.autoRefreshDays.description": "从 models.dev 下载的间隔天数。",
  "setting.providers.pricing.refreshConnectedProviders": "已连接服务商定价",
  "setting.providers.pricing.refreshConnectedProviders.description":
    "通过 models.dev 在本地匹配额外的已连接服务商。需要最新或已下载的定价。",
  "setting.system.oldCommands": "旧命令名称",
  "setting.system.oldCommands.description": "4.x/5.x 的 /tokens_* 命令。重启后命令列表才会更新。",
  "setting.system.exportFile": "配额文件(JSON)",
  "setting.system.exportFile.description": "供状态栏和脚本使用。",
  "setting.system.telemetry": "OpenTelemetry 指标",
  "setting.system.telemetry.description": "通过 OpenCode 发布配额与缓存时间数据。",
  "setting.providers.custom": "自定义服务商",
  "setting.providers.custom.description": "在“服务商”一节下逐个启用。",
  "setting.providers.anthropic.binaryPath": "Claude CLI 路径",
  "setting.providers.anthropic.binaryPath.description": "查询 Claude 限额时运行的命令。",
  "setting.system.exportPath": "配额文件路径",
  "setting.system.exportPath.description": "留空则使用缓存目录。",
  "setting.version": "设置版本",
  "setting.version.description": "自动设置。",
  "option.statusLine.detail.auto": "能显示多少就显示多少",
  "option.statusLine.detail.one": "单个服务商,大进度条",
  "option.statusLine.detail.full": "进度条、百分比与重置",
  "option.statusLine.detail.bar": "进度条与百分比",
  "option.statusLine.detail.reset": "百分比与重置",
  "option.statusLine.detail.numbers": "仅百分比",
  "option.toast.afterReply.off": "关闭",
  "option.toast.afterReply.always": "始终",
  "option.toast.afterReply.low": "仅在所剩不多时",
  "option.toast.resetNotice.off": "关闭",
  "option.toast.resetNotice.weekly": "每周限额",
  "option.toast.resetNotice.all": "所有限额",
  "option.toast.layout.grouped": "分组",
  "option.toast.layout.detailed": "详细",
  "option.colors.levelBy.left": "剩余比例",
  "option.colors.levelBy.pace": "消耗速度",
  "option.layout.bar.blocks": "▇▇▇░ 方块",
  "option.layout.bar.rounded-blocks": "圆角方块",
  "option.layout.bar.shades": "▓▓░ 明暗",
  "option.layout.bar.rounded-shades": "圆角明暗",
  "option.layout.bar.line": "━━─ 线条",
  "option.layout.bar.squares": "■■□ 方形",
  "option.layout.bar.dots": "●●○ 圆点",
  "option.layout.bar.none": "无进度条",
  "option.words.percent.left": "剩余 58%",
  "option.words.percent.remaining": "剩余 58%",
  "option.words.percent.bare": "58%",
  "option.words.percent.used": "已用 42%",
  "option.words.reset.smart": "2h 14m · 5.1d",
  "option.words.reset.exact": "2h 14m · 5d 3h 20m",
  "option.words.reset.compact": "2h14m · 5d3h20m",
  "option.words.reset.short": "2h · 5d 3h",
  "option.words.reset.decimal": "2.2h · 5.1d",
  "option.words.reset.percent": "62% · 5d",
  "option.words.rowNames.short": "5h, 7d, 30d",
  "option.words.rowNames.full": "每周,每天,…",
  "option.words.detail.summary": "仅主要行",
  "option.words.detail.detailed": "所有行",
  "option.words.sessionTokens.current": "当前会话",
  "option.words.sessionTokens.tree": "含子代理",
  "option.providers.cursor.plan.none": "未设置",
  "option.providers.cursor.plan.pro": "Pro",
  "option.providers.cursor.plan.pro-plus": "Pro+",
  "option.providers.cursor.plan.ultra": "Ultra",
  "option.providers.pricing.source.auto": "最新定价表",
  "option.providers.pricing.source.bundled": "仅内置定价表",
  "option.providers.pricing.source.runtime": "仅已下载定价表",
  "option.providers.checking.requestTimeoutMs.unset": "各服务商自定",
  "option.minutes": "每 {{count}} 分钟",
  "option.seconds": "{{count}} 秒后",
  "option.color.theme": "跟随主题",
  "option.color.text": "文字",
  "option.color.muted": "次要",
  "option.color.accent": "强调色",
  "option.color.green": "绿色",
  "option.color.yellow": "黄色",
  "option.color.red": "红色",
  "option.color.blue": "蓝色",
  "option.color.bar": "进度条颜色",
  "preset.toast": "浮动提示时机",
  "preset.colors": "颜色预设",
  "preset.layout": "布局预设",
  "preset.words": "文字样式",
  "preset.description": "更新下方设置。",
  "preset.toast.only failures": "仅失败时",
  "preset.toast.quiet": "安静",
  "preset.toast.normal": "常规",
  "preset.toast.every reply": "每次回复",
  "preset.colors.theme colors": "主题颜色",
  "preset.colors.grey": "灰色",
  "preset.layout.compact": "紧凑",
  "preset.layout.normal": "常规",
  "preset.layout.large": "宽松",
  "preset.words.normal": "常规",
  "preset.words.short": "简短",
  "preset.words.spelled out": "完整拼写",
  "editor.summary": "显示、隐藏或排列服务商与行",
  "editor.summaryNames": "显示、隐藏、排列或重命名服务商与行",
  "editor.summaryWindow": "显示、隐藏或排列服务商并选择时间窗口",
  "editor.empty": "服务商将在首次检查后出现。",
  "editor.show": "显示 {{name}}",
  "editor.rename": "重命名 {{name}}",
  "editor.window": "{{name}} 的时间窗口",
  "editor.up": "上移 {{name}}",
  "editor.down": "下移 {{name}}",
  "editor.allProviders": "全部服务商",
  "editor.allProvidersNote": "单独设置优先",
  "editor.sameAsAll": "同全部",
  "settings.window.lowest": "剩余最少",
  "providers.builtIn": "内置",
  "providers.found": "已找到",
  "providers.failing": "已找到 · 失败",
  "providers.notFound": "未找到",
  "providers.defined.one": "已定义 {{count}} 个",
  "providers.defined.other": "已定义 {{count}} 个",
  "providers.switch": "检查 {{name}}",
  "providers.custom": "自定义服务商",
  "providers.custom.local": "本地估算,不发送任何数据。",
  "providers.custom.remote": "将 {{key}} 中的密钥发送至 {{url}}。",
  "providers.custom.insecure": "明文 HTTP 会未经加密地发送你的密钥。",
  "providers.custom.changed": "自你上次确认后已更改,请再次检查。",
  "plugin.notices": "通知",
  "plugin.noNotices": "暂无通知。",
  "plugin.status": "安装检查(/quota_status)",
  "plugin.statusLoading": "正在检查安装…",
  "plugin.copy": "复制",
  "plugin.copied": "已复制",
  "plugin.loadFailed": "无法加载:{{message}}",
  "file.default": "默认:{{value}}",
  "file.open": "打开 settings.jsonc",
  "file.reveal": "在文件夹中显示",
  "file.copyPath": "复制路径",
  "opencode.panel": "侧面板已打开",
  "opencode.panel.description": "折叠时每个服务商显示一行。",
  "opencode.theme": "主题与深浅色",
  "opencode.theme.description": "配额跟随 OpenCode 的主题与模式。",
  "opencode.openSettings": "打开外观设置",
};
function t(key, params) {
  return (Object.hasOwn(en, key) ? en[key] : key).replace(/\{\{(\w+)\}\}/gu, (_, name) =>
    String(params?.[name] ?? ""),
  );
}
// src/core/windows.ts
var HOUR_MS = 36e5;
var DAY_MS = 24 * HOUR_MS;
var WINDOWS = {
  rpm: {
    label: "每分钟",
    short: "1m",
    lengthMs: 6e4,
    resets: false,
  },
  hour: {
    label: "每小时",
    short: "1h",
    lengthMs: HOUR_MS,
    resets: true,
  },
  five_hour: {
    label: "5h",
    short: "5h",
    lengthMs: 5 * HOUR_MS,
    resets: true,
  },
  session: {
    label: "会话",
    short: "会话",
    resets: false,
  },
  day: {
    label: "每天",
    short: "1d",
    lengthMs: DAY_MS,
    resets: true,
  },
  week: {
    label: "每周",
    short: "7d",
    lengthMs: 7 * DAY_MS,
    resets: true,
  },
  month: {
    label: "每月",
    short: "30d",
    resets: true,
  },
  year: {
    label: "每年",
    short: "1y",
    resets: true,
  },
  mcp: {
    label: "MCP",
    short: "MCP",
    resets: false,
  },
  code_review: {
    label: "代码审查",
    short: "审查",
    resets: false,
  },
};
function isQuotaWindow(value) {
  return typeof value === "string" && Object.hasOwn(WINDOWS, value);
}
// src/settings/shared.ts
/** The names a color setting takes besides "#rrggbb": theme colors, and the row's bar color. */
var THEME_COLOR_NAMES = ["text", "muted", "accent", "green", "yellow", "red", "blue", "bar"];
/** The setting kinds that hold an object by id, which a patch merges entry by entry. */
var RECORD_KINDS = ["names", "rowOrder", "window"];
/**
 * Settings where no value is not the same as the default value: unset, the providers with their
 * own request timeout use it; set, every provider uses that one.
 */
var UNSET_IS_NOT_DEFAULT = /* @__PURE__ */ new Set(["providers.checking.requestTimeoutMs"]);
/** Why a custom provider is not switched on: its definition is not the one the user saw. */
var CHANGED_SINCE_REVIEW = "与你确认过的定义不一致，请重新检查";
/** Sets a dotted key in a nested object, making the groups on the way. */
function setPath(target, key, value) {
  const parts = key.split(".");
  let group = target;
  for (const part of parts.slice(0, -1)) {
    group[part] ??= {};
    group = group[part];
  }
  group[parts[parts.length - 1]] = value;
}
// src/settings/display.ts
var bool = (value) => ({
  kind: "boolean",
  default: value,
});
var resetFormats = ["off", "count", "compact", "expiry", "countdown", "detailed"];
var choice = (values, value) => ({
  kind: "choice",
  values,
  default: value,
});
var above0 = (value) => ({
  kind: "number",
  integer: false,
  above: 0,
  default: value,
});
var whole = (min, max) => ({
  kind: "number",
  integer: true,
  min,
  max,
});
var USD = {
  kind: "number",
  integer: false,
  above: 0,
  nullable: true,
  default: null,
};
/** Every setting by its dotted key with its default, in the order a new file lists them. */
var SETTINGS_SCHEMA = {
  version: {
    ...whole(6, 6),
    default: 6,
  },
  "sidebar.show": bool(true),
  "sidebar.sessionTokens": bool(true),
  "sidebar.showPlan": bool(true),
  "sidebar.resetCredits": choice(resetFormats, "compact"),
  "sidebar.runsOut": bool(true),
  "sidebar.hidden": {
    kind: "strings",
    default: [],
  },
  "sidebar.providerOrder": {
    kind: "strings",
    dividers: true,
    default: [],
  },
  "sidebar.rowOrder": {
    kind: "rowOrder",
    default: {},
  },
  "sidebar.names": {
    kind: "names",
    default: {},
  },
  "collapsed.show": bool(true),
  "collapsed.runsOut": bool(false),
  "collapsed.hidden": {
    kind: "strings",
    default: [],
  },
  "collapsed.providerOrder": {
    kind: "strings",
    default: [],
  },
  "collapsed.rowOrder": {
    kind: "rowOrder",
    default: {},
  },
  /** A window by provider id; `ALL_PROVIDERS` ("*") for every provider without its own. */
  "collapsed.window": {
    kind: "window",
    default: {},
  },
  "statusLine.show": bool(true),
  /** Terminal session prompt only. */
  "statusLine.position": choice(["below", "above"], "below"),
  "statusLine.resetCredits": choice(resetFormats, "off"),
  /** The TUI's: also while a sidebar panel shows quota; else only when none is on screen. */
  "statusLine.withSidebar": bool(false),
  /** Desktop's: the bottom strip in sessions and on Home. */
  "statusLine.strip": bool(true),
  /** Desktop's: also while the Quota tab shows in the side panel; else only when it does not. */
  "statusLine.withSidePanel": bool(true),
  /** Desktop's: the pill above the message box. */
  "statusLine.composerPill": bool(true),
  "statusLine.showPlan": bool(true),
  "statusLine.runsOut": bool(false),
  "statusLine.hidden": {
    kind: "strings",
    default: [],
  },
  "statusLine.providerOrder": {
    kind: "strings",
    default: [],
  },
  "statusLine.rowOrder": {
    kind: "rowOrder",
    default: {},
  },
  "statusLine.window": {
    kind: "window",
    default: {},
  },
  "statusLine.detail": choice(["auto", "one", "full", "bar", "reset", "numbers"], "auto"),
  "statusLine.width": {
    ...whole(0, 1e3),
    default: 0,
  },
  "statusLine.autoScrollSeconds": {
    ...whole(0, 600),
    default: 0,
  },
  "statusLine.home": bool(false),
  "toast.show": bool(true),
  "toast.runsOut": bool(true),
  "toast.hidden": {
    kind: "strings",
    default: [],
  },
  "toast.providerOrder": {
    kind: "strings",
    default: [],
  },
  "toast.rowOrder": {
    kind: "rowOrder",
    default: {},
  },
  "toast.names": {
    kind: "names",
    default: {},
  },
  "toast.afterReply": choice(["off", "always", "low"], "low"),
  "toast.afterQuestion": bool(false),
  "toast.afterCompaction": bool(true),
  "toast.whenAllFail": bool(true),
  "toast.resetNotice": choice(["off", "weekly", "all"], "off"),
  /** "grouped": a line per row under its provider; "detailed": v5's two lines per row. */
  "toast.layout": choice(["grouped", "detailed"], "grouped"),
  "toast.seconds": {
    ...whole(1, 120),
    default: 9,
  },
  "toast.sessionTokens": bool(true),
  "colors.good": {
    kind: "color",
    default: void 0,
  },
  "colors.warning": {
    kind: "color",
    default: void 0,
  },
  "colors.low": {
    kind: "color",
    default: void 0,
  },
  "colors.empty": {
    kind: "color",
    default: void 0,
  },
  "colors.title": {
    kind: "color",
    default: void 0,
  },
  "colors.provider": {
    kind: "color",
    default: void 0,
  },
  "colors.account": {
    kind: "color",
    default: void 0,
  },
  "colors.label": {
    kind: "color",
    default: void 0,
  },
  "colors.percent": {
    kind: "color",
    default: void 0,
  },
  "colors.reset": {
    kind: "color",
    default: void 0,
  },
  "colors.value": {
    kind: "color",
    default: void 0,
  },
  "colors.error": {
    kind: "color",
    default: void 0,
  },
  "colors.statusName": {
    kind: "color",
    default: void 0,
  },
  "colors.separator": {
    kind: "color",
    default: void 0,
  },
  "colors.arrows": {
    kind: "color",
    default: void 0,
  },
  /**
   * What the bar colors follow: "left", the share left against the two levels below; "pace", how
   * fast the limit is used against even use until its reset (the share left without a reset).
   */
  "colors.levelBy": choice(["left", "pace"], "left"),
  "colors.warningBelow": {
    ...whole(0, 100),
    default: 50,
  },
  "colors.lowBelow": {
    ...whole(0, 100),
    default: 20,
  },
  "layout.bar": choice(
    ["blocks", "rounded-blocks", "shades", "rounded-shades", "line", "squares", "dots", "none"],
    "blocks",
  ),
  /** "fill": the room the other columns leave, up to each place's most. */
  "layout.barWidth": {
    ...whole(1, 30),
    word: "fill",
    default: "fill",
  },
  /** The ┃ mark where even use would be, in every place's bars, the Limits tab's too. */
  "layout.evenUse": bool(true),
  "layout.indent": {
    ...whole(0, 4),
    default: 1,
  },
  /** The most columns a row name takes; the name column fits the names next to a bar. */
  "layout.labelWidth": {
    ...whole(3, 20),
    default: 8,
  },
  /** Empty lines between providers in the sidebar. */
  "layout.providerGap": {
    ...whole(0, 2),
    default: 1,
  },
  /** Between providers on the status line. */
  "layout.separator": {
    kind: "separator",
    maxLength: 5,
    default: " · ",
  },
  /**
   * The share every client shows: "58% left", "58% remaining", "58%", or "42% used". `used` also
   * fills the bars and their even-use mark with the share used. The expanded sidebar panel says
   * the word in its title ("▼ Quota used") and leaves it off its rows; other places keep it.
   */
  "words.percent": choice(["left", "remaining", "bare", "used"], "left"),
  /**
   * "4.5d" (smart), "2h 14m", "2h14m", "2h", "2.2h" (with `resetDecimals`), or "percent": the
   * share of the window's time left (used, with `percent` "used"), then the time in its largest
   * unit ("58%/91% 4d"); that time alone when the window's start is unknown.
   */
  "words.reset": choice(["smart", "exact", "compact", "short", "decimal", "percent"], "smart"),
  /** Decimals of the "decimal" reset style. */
  "words.resetDecimals": {
    ...whole(0, 4),
    default: 1,
  },
  /**
   * How the sidebar, the collapsed panel, the status line and toasts name a row: "short" by its
   * window ("5h", "7d") unless another row of its provider has the same one, "full" by its label.
   * A row you renamed shows your name in both.
   */
  "words.rowNames": choice(["short", "full"], "short"),
  /** "detailed" also shows supplementary rows. */
  "words.detail": choice(["summary", "detailed"], "summary"),
  /** Show only the providers serving the session's current model. */
  "words.onlyCurrentModel": bool(false),
  /** Prefix multiple custom providers with "Custom providers (...)". Off keeps it on clashes or partial errors. */
  "words.customProviderPrefix": bool(true),
  /** Session tokens of this session, or with its subagents. */
  "words.sessionTokens": choice(["current", "tree"], "current"),
  "providers.off": {
    kind: "providers",
    default: [],
  },
  "providers.custom": {
    kind: "customProviders",
    default: [],
    fileOnly: true,
  },
  /** The Claude CLI quota runs for Claude limits. */
  "providers.anthropic.binaryPath": {
    kind: "path",
    allowCommand: true,
    default: "claude",
    fileOnly: true,
  },
  "providers.cursor.plan": choice(["none", "pro", "pro-plus", "ultra"], "none"),
  "providers.cursor.includedApiUsd": USD,
  "providers.cursor.billingCycleStartDay": {
    ...whole(1, 28),
    nullable: true,
    default: null,
  },
  "providers.opencode.monthlyLimitUsd": USD,
  "providers.openai.codexCliSource": bool(false),
  "providers.openai.resetCredits": bool(false),
  "providers.checking.minIntervalMs": above0(3e5),
  "providers.checking.requestTimeoutMs": above0(5e3),
  "providers.checking.waitForQuotaReset": bool(true),
  "providers.pricing.source": choice(["auto", "bundled", "runtime"], "auto"),
  "providers.pricing.autoRefreshDays": {
    ...whole(1),
    default: 7,
  },
  "providers.pricing.refreshConnectedProviders": bool(false),
  "system.exportFile": bool(false),
  /** "" = `$XDG_CACHE_HOME/opencode/quota-export.json`. */
  "system.exportPath": {
    kind: "path",
    allowEmpty: true,
    default: "",
    fileOnly: true,
  },
  "system.telemetry": bool(false),
  /** The 4.x and 5.x /tokens_* commands, each `/quota_usage` on its range. */
  "system.oldCommands": bool(true),
  /** TUI only: "new" opens Customize; "classic" shows the old Layout and Colors tabs. */
  "system.settingsMenu": choice(["new", "classic"], "new"),
};
var SURFACE_GROUPS = ["sidebar", "collapsed", "statusLine", "toast", "colors", "layout", "words"];
/** The theme color each role follows unless its setting picks another. */
var ROLE_THEME = {
  good: "green",
  warning: "yellow",
  low: "red",
  empty: "muted",
  title: "text",
  provider: "text",
  account: "muted",
  label: "text",
  percent: "bar",
  reset: "muted",
  value: "muted",
  error: "red",
  statusName: "muted",
  separator: "muted",
  arrows: "accent",
};
function checkNumber(rule, value) {
  if (value === null) return rule.nullable === true;
  if (rule.word !== void 0 && value === rule.word) return true;
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    (!rule.integer || Number.isInteger(value)) &&
    (rule.min === void 0 || value >= rule.min) &&
    (rule.above === void 0 || value > rule.above) &&
    (rule.max === void 0 || value <= rule.max)
  );
}
function isStringList(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
/** Checks the plain value kinds; paths and provider definitions are checked by the server. */
function checkValue(rule, value) {
  const invalid = { valid: false };
  switch (rule.kind) {
    case "boolean":
      return typeof value === "boolean"
        ? {
            value,
            valid: true,
          }
        : invalid;
    case "choice":
      return typeof value === "string" && rule.values.includes(value)
        ? {
            value,
            valid: true,
          }
        : invalid;
    case "number":
      return checkNumber(rule, value)
        ? {
            value,
            valid: true,
          }
        : invalid;
    case "strings": {
      if (!isStringList(value)) return invalid;
      const seen = /* @__PURE__ */ new Set();
      return {
        value: value.filter((id) => {
          if (id === "---") return rule.dividers === true;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        }),
        valid: true,
      };
    }
    case "separator":
      return typeof value === "string" && value.length <= rule.maxLength
        ? {
            value,
            valid: true,
          }
        : invalid;
    case "color":
      return value === void 0 ||
        THEME_COLOR_NAMES.includes(String(value)) ||
        (typeof value === "string" && /^#[0-9a-f]{6}$/iu.test(value))
        ? {
            value,
            valid: true,
          }
        : invalid;
    case "names":
    case "rowOrder":
    case "window": {
      if (!isRecord(value)) return invalid;
      const entries = Object.entries(value).filter(([id]) => id !== "---");
      const valid = (item) =>
        rule.kind === "names"
          ? typeof item === "string"
          : rule.kind === "rowOrder"
            ? isStringList(item)
            : item === "lowest" || isQuotaWindow(item);
      const kept = entries.filter(([, item]) => valid(item));
      return {
        value: Object.fromEntries(
          kept.map(([id, item]) => [
            id,
            Array.isArray(item) ? item.filter((row) => row !== "---") : item,
          ]),
        ),
        valid: kept.length === entries.length,
      };
    }
    default:
      return invalid;
  }
}
/** Defaults are JSON values or undefined. Desktop has no structured clone API. */
function copyDefault(value) {
  return value && typeof value === "object" ? JSON.parse(JSON.stringify(value)) : value;
}
/** Reads saved dotted values over the rules' defaults, optionally for only the display groups. */
function readValues(values, surfacesOnly = false) {
  const settings = {};
  const groups = SURFACE_GROUPS;
  for (const [key, rule] of Object.entries(SETTINGS_SCHEMA)) {
    if (surfacesOnly && !groups.includes(key.split(".")[0])) continue;
    const saved = Object.hasOwn(values, key) ? values[key] : void 0;
    const value = saved === void 0 ? void 0 : checkValue(rule, saved).value;
    setPath(settings, key, value === void 0 ? copyDefault(rule.default) : value);
  }
  return settings;
}
/** The display groups in saved values, with defaults for missing or invalid values. */
function settingsFromValues(values) {
  return readValues(values, true);
}
// src/gui/surface-settings.ts
function surfaceSettings(snapshot, preview) {
  return settingsFromValues({
    ...snapshot?.settings?.values,
    ...preview,
  });
}
// src/lib/signal.ts
function createHostSignalFactory(onChange) {
  return (value) => [
    () => value,
    (next) => {
      const updated = typeof next === "function" ? next(value) : next;
      if (updated === value) return;
      value = updated;
      onChange();
    },
  ];
}
// src/view/columns.ts
var PRINTABLE_ASCII = /^[\x20-\x7e]*$/;
function hangul(char) {
  const code = char.charCodeAt(0);
  if (code < 4352) return;
  if (code <= 4447 || (code >= 43360 && code <= 43388)) return "L";
  if (code <= 4519 || (code >= 55216 && code <= 55238)) return "V";
  if (code <= 4607 || (code >= 55243 && code <= 55291)) return "T";
  if (code >= 44032 && code <= 55203) return (code - 44032) % 28 === 0 ? "LV" : "LVT";
}
/** UAX #29 GB6–GB8, applied to adjacent code points. */
function joinsHangul(before, next) {
  if (before === "L") return next === "L" || next === "V" || next === "LV" || next === "LVT";
  if (before === "LV" || before === "V") return next === "V" || next === "T";
  return (before === "LVT" || before === "T") && next === "T";
}
var REGIONAL_INDICATOR = /^[\u{1F1E6}-\u{1F1FF}]$/u;
/** Join marks, emoji modifiers, flag pairs, Hangul and zero-width-joiner sequences on small hosts. */
function fallbackGraphemes(text) {
  const groups = [];
  let previous;
  for (const char of text) {
    const next = hangul(char);
    const last = groups[groups.length - 1];
    if (
      last &&
      (/[\p{Mark}\p{Emoji_Modifier}\u200D\u{E0020}-\u{E007F}]/u.test(char) ||
        last.segment.endsWith("‍") ||
        (char === "\n" && last.segment === "\r") ||
        joinsHangul(previous, next) ||
        (REGIONAL_INDICATOR.test(char) && REGIONAL_INDICATOR.test(last.segment)))
    )
      last.segment += char;
    else groups.push({ segment: char });
    previous = next;
  }
  return groups;
}
function graphemes(text) {
  return fallbackGraphemes(text);
}
/** East Asian Wide and Fullwidth blocks: Hangul Jamo, CJK, kana, Hangul, fullwidth forms. */
var WIDE =
  /^[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFD}]/u;
var EMOJI = /\p{Emoji_Presentation}|\uFE0F/u;
var INVISIBLE = /^[\p{Cc}\p{Cf}\p{Mn}\p{Me}]+$/u;
function graphemeColumns(grapheme) {
  if (INVISIBLE.test(grapheme)) return 0;
  return WIDE.test(grapheme) || EMOJI.test(grapheme) ? 2 : 1;
}
function columnsOf(text) {
  if (PRINTABLE_ASCII.test(text)) return text.length;
  let columns = 0;
  for (const { segment } of graphemes(text)) columns += graphemeColumns(segment);
  return columns;
}
/** The longest start of `text` that fits in `width` columns. */
function sliceColumns(text, width) {
  if (Number.isNaN(width)) return text;
  if (PRINTABLE_ASCII.test(text)) return width <= 0 ? "" : text.slice(0, width);
  let slice = "";
  let columns = 0;
  for (const { segment } of graphemes(text)) {
    columns += graphemeColumns(segment);
    if (columns > width) break;
    slice += segment;
  }
  return slice;
}
/** `text` cut to `width` columns, ending in "…" when cut. */
function truncateColumns(text, width) {
  if (columnsOf(text) <= width) return text;
  return width <= 0 ? "" : `${sliceColumns(text, width - 1)}…`;
}
/** `text` with spaces after it up to `width` columns (never cut). */
function padEndColumns(text, width) {
  return text + " ".repeat(Math.max(0, width - columnsOf(text)));
}
// src/view/format.ts
/** Shortest decimal spelling, expanded before rounding (including 1e-7 and 1e+21). */
function decimalParts(value) {
  const [mantissa, exponent] = String(Math.abs(value)).split("e");
  const [integer, fraction = ""] = mantissa.split(".");
  if (!exponent) return [integer, fraction];
  const digits = integer + fraction;
  const point = integer.length + Number(exponent);
  return point <= 0
    ? ["0", "0".repeat(-point) + digits]
    : [digits.padEnd(point, "0").slice(0, point), digits.slice(point)];
}
/** Round decimal digits half up, without losing precision to binary multiplication. */
function roundDigits(digits, keep) {
  const head = digits.slice(0, keep);
  if ((digits[keep] ?? "0") < "5") return head;
  let i = head.length - 1;
  while (head[i] === "9") i--;
  return (
    (i < 0 ? "1" : head.slice(0, i) + String(Number(head[i]) + 1)) + "0".repeat(head.length - i - 1)
  );
}
function sign(value) {
  return value < 0 || Object.is(value, -0) ? "-" : "";
}
/** "$1,234.56", "$0.00", and "<$0.01" for an amount above 0 that would show as $0.00. */
function formatUsd(usd) {
  const prefix = sign(usd) + "$";
  if (!Number.isFinite(usd)) return prefix + (Number.isNaN(usd) ? "NaN" : "∞");
  const [integer, fraction] = decimalParts(usd);
  const cents = roundDigits(integer + fraction.padEnd(2, "0"), integer.length + 2);
  if (usd > 0 && cents === "000") return "<$0.01";
  return prefix + groupDigits(cents.slice(0, -2)) + "." + cents.slice(-2);
}
/** Whole below 1,000, then always three significant digits: "950", "12.3K", "8.00M", "13.4B". */
function formatTokens(count) {
  const whole = Math.round(count);
  if (whole < 1e3 || Number.isNaN(whole)) return String(whole);
  if (!Number.isFinite(whole)) return "∞";
  const [digits] = decimalParts(whole);
  const rounded = roundDigits(digits, 3) + "0".repeat(digits.length - 3);
  const scale = Math.min(4, Math.floor((rounded.length - 1) / 3));
  const point = rounded.length - scale * 3;
  const integer = rounded.slice(0, point);
  const fraction = point < 3 ? "." + rounded.slice(point, 3) : "";
  return (point >= 5 ? groupDigits(integer) : integer) + fraction + ["", "K", "M", "B", "T"][scale];
}
/** A request count shown exactly, with grouped digits rather than token-style compact notation. */
function formatCount(count) {
  const whole = Math.round(count);
  if (Number.isNaN(whole)) return "NaN";
  return sign(whole) + (Number.isFinite(whole) ? groupDigits(decimalParts(whole)[0]) : "∞");
}
/** A 0..1 share with one decimal: "92.5%", "5.0%", "100.0%"; "<0.1%" above 0; "0%" for 0. */
function formatShare(share) {
  if (share === 0) return "0%";
  const text = (share * 100).toFixed(1);
  return share > 0 && text === "0.0" ? "<0.1%" : `${text}%`;
}
/** The words until the server sends its own (docs/v6-build.local.md §5). */
var DEFAULT_WORDS = {
  percent: "left",
  reset: "smart",
  resetDecimals: 1,
  rowNames: "short",
  detail: "summary",
  onlyCurrentModel: false,
  customProviderPrefix: true,
  sessionTokens: "current",
};
var PERCENT_WORDS = {
  left: "剩余",
  remaining: "剩余",
  bare: "",
  used: "已用",
};
/** The word after a percent ("left", "used", or "" for the bare style). */
function percentWord(words) {
  return PERCENT_WORDS[words.percent];
}
/** A raw percent left as a whole number from 0 to 100. */
function clampPercent(percent) {
  return Math.max(0, Math.min(100, Math.round(percent)));
}
/**
 * The share every surface shows: the percent left as the row has it, or the percent used when
 * `words.percent` is "used". Bars, marks and percents read it, so the number and the bar agree.
 */
function shownPercent(words, percentRemaining) {
  const left = clampPercent(percentRemaining);
  return words.percent === "used" ? 100 - left : left;
}
/**
 * Where a row's even-use mark sits on its bar, in percent from the left: as the row has it, or
 * turned around when `words.percent` is "used", so the mark reads like the bar's fill.
 */
function shownEvenLeft(words, evenLeft) {
  return words.percent === "used" ? 100 - evenLeft : evenLeft;
}
/** "58% left", "42% used", or "58%" without the word. */
function percentText(words, percentRemaining, withWord) {
  const value = shownPercent(words, percentRemaining);
  const word = withWord ? percentWord(words) : "";
  return word ? `${value}% ${word}` : `${value}%`;
}
/**
 * docs/v6-plan.local.md §4.7. Zero units are dropped in every style; the past is "now".
 * "smart" rounds to the nearest: a day or more in days with one decimal ("4.5d"), from 12 hours
 * in whole hours ("23h"), below that like "exact" ("11h 35m"). A time that rounds to 24 hours
 * is "1.0d".
 */
function formatDuration(ms, style, decimals) {
  if (!(ms > 0)) return "现在";
  const minutes = Math.ceil(ms / 6e4);
  if (style === "smart" && minutes >= 720) {
    const hours = Math.round(minutes / 60);
    return hours < 24 ? `${hours}h` : `${(Math.round(minutes / 144) / 10).toFixed(1)}d`;
  }
  if (style === "decimal")
    return minutes >= 1440
      ? `${(minutes / 1440).toFixed(decimals)}d`
      : `${(minutes / 60).toFixed(decimals)}h`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  let parts = [days && `${days}d`, hours && `${hours}h`, rest && `${rest}m`].filter((part) =>
    Boolean(part),
  );
  if (style === "short") parts = parts.slice(0, days ? 2 : 1);
  return parts.join(style === "compact" ? "" : " ");
}
/**
 * How old a provider's rows are, from `okAtMs` (its last good check), for the Limits tabs, where
 * you can refresh: "checked just now" under a minute (and for a time ahead of `nowMs`), else
 * "checked 4 min ago", "checked 2 h ago", "checked 3 d ago", rounded down. Undefined before
 * the provider's first good check.
 */
function checkedAgoText(okAtMs, nowMs) {
  if (okAtMs === void 0) return void 0;
  const minutes = Math.floor((nowMs - okAtMs) / 6e4);
  if (minutes < 1) return "刚刚检查";
  if (minutes < 60) return `${minutes} 分钟前检查`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前检查`;
  return `${Math.floor(minutes / 1440)} 天前检查`;
}
/** A time in its largest unit ("28d", "2h", "40m"); "now" for the past. The "percent" reset style uses it. */
function largestUnit(ms) {
  return formatDuration(ms, "short", 0).split(" ")[0];
}
var BAR_CHARACTERS = {
  blocks: ["█", "░"],
  "rounded-blocks": ["█", "░"],
  shades: ["▓", "░"],
  "rounded-shades": ["▓", "░"],
  line: ["━", "─"],
  squares: ["■", "□"],
  dots: ["●", "○"],
};
function roundedBar(shape) {
  return shape === "rounded-blocks" || shape === "rounded-shades";
}
/** A bar in two parts (filled, empty), so each can have its own color; `percentRemaining` is the share the bar shows. */
function barParts(shape, percentRemaining, width) {
  if (shape === "none" || width <= 0) return ["", ""];
  const [full, empty] = BAR_CHARACTERS[shape];
  const filled = Math.round((clampPercent(percentRemaining) / 100) * width);
  const left = full.repeat(filled);
  const right = empty.repeat(width - filled);
  if (width < 2 || !roundedBar(shape)) return [left, right];
  const capped = `\uE0B6${(left + right).slice(1, -1)}\uE0B4`;
  return [capped.slice(0, filled), capped.slice(filled)];
}
/**
 * The cell of a bar `width` cells wide where even use would be (the ┃ even-use mark): `evenLeft` is the
 * percent even use leaves now (`core/pace.ts`).
 */
function evenUseCell(evenLeft, width) {
  return Math.max(0, Math.min(width - 1, Math.round((evenLeft / 100) * width)));
}
/** Plenty left, getting low, or almost out; "almost out" wins where both would. */
function levelOf(percentRemaining, thresholds) {
  const left = clampPercent(percentRemaining);
  if (left < thresholds.lowBelow) return "low";
  return left < thresholds.warningBelow ? "warning" : "good";
}
/**
 * The level for a pace: "good" at or under even use, "warning" up to 5 points faster, "low"
 * faster than that. At a window's start even use leaves about 100%, so an untouched limit is
 * on track; it reads as good, not as a warning. Before a tenth of the window has passed, one
 * burst of use reads as fast, so a fast pace gives no level and the row keeps the share-left
 * colors: a nearly used-up limit is still "low" then.
 */
function paceLevel(pace, percentRemaining) {
  if (pace.kind === "spare") return "good";
  if (pace.kind === "on_track")
    return clampPercent(percentRemaining) >= pace.evenLeft ? "good" : "warning";
  return pace.early ? void 0 : "low";
}
/**
 * The level a row's bar shows: with `levelBy` "pace", its level by pace when it has one; else
 * the level of its percent left.
 */
function barLevel(colors, percentRemaining, paceLevel) {
  return colors.levelBy === "pace" && paceLevel ? paceLevel : levelOf(percentRemaining, colors);
}
function groupDigits(integer) {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/gu, ",");
}
/** Round the provider's non-negative decimal without converting it to a floating-point number. */
function codexCreditText(decimal) {
  const [whole = "0", fraction = ""] = decimal.split(".");
  const digits = roundDigits(whole + fraction.padEnd(2, "0"), whole.length + 2);
  if (/^0+$/u.test(digits) && /[1-9]/u.test(fraction)) return "<0.01";
  return `${groupDigits(digits.slice(0, -2))}.${digits.slice(-2)}`;
}
/**
 * "$12.40", "12.40 EUR", "1 request", "1,200 requests", "30 nano". A count unit is one word
 * ("request"); it is plural for every number but 1, and the plain "unit" is not shown.
 */
function amountText(amount) {
  const { unit } = amount;
  if (unit.kind === "currency") {
    const value = Number(amount.decimal);
    const sign = value < 0 ? "-" : "";
    const [integer = "0", cents = "00"] = Math.abs(value).toFixed(2).split(".");
    const money = `${groupDigits(integer)}.${cents}`;
    return unit.code === "USD" ? `${sign}$${money}` : `${sign}${money} ${unit.code}`;
  }
  const [integer = "0", fraction] = amount.decimal.replace(/^-/u, "").split(".");
  const number = `${amount.decimal.startsWith("-") ? "-" : ""}${groupDigits(integer)}${fraction ? `.${fraction}` : ""}`;
  if (unit.kind === "custom") return `${number} ${unit.symbol}`;
  if (unit.unit === "unit") return number;
  return `${number} ${integer === "1" && !fraction ? unit.unit : `${unit.unit}s`}`;
}
function localExpiry(iso) {
  const date = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function resetCreditText(row, format, separator, words, nowMs) {
  const count = row.amount ? amountText(row.amount) : "";
  if (format === "count" || format === "off") return count;
  const next = row.resetCreditExpiries?.find((iso) => Date.parse(iso) > nowMs);
  if (!next) return count;
  if (format === "countdown") {
    const style = words.reset === "percent" ? "short" : words.reset;
    return count + separator + formatDuration(Date.parse(next) - nowMs, style, words.resetDecimals);
  }
  const date = localExpiry(next);
  if (format === "expiry") return count + separator + date.slice(0, 10);
  return count + separator + date.slice(5, format === "compact" ? 10 : void 0);
}
/** The value of a row without a percent: its text, amount, used/limit, or yes/no. */
function rowValueText(row, codexCredits) {
  if (row.text !== void 0) return row.text;
  if (row.amount) {
    if (row.id === "openai.reset_credits") {
      const next = row.resetCreditExpiries?.[0];
      return amountText(row.amount) + (next ? ` · 到期 ${localExpiry(next).slice(0, 10)}` : "");
    }
    if (
      row.id === "openai.codex_credits" &&
      row.type === "balance" &&
      row.amount.unit.kind === "count" &&
      row.amount.unit.unit === "credit"
    ) {
      const amount = codexCreditText(row.amount.decimal);
      if (codexCredits === "compact") return amount;
      return `剩余 ${amount} ${amount === "1.00" ? "credit" : "credits"}`;
    }
    const amount = amountText(row.amount);
    if (row.type === "balance") return `${amount} 剩余`;
    return row.type === "usage" ? `${amount} 已用` : amount;
  }
  if (row.remaining) return `${amountText(row.remaining)} 剩余`;
  if (row.used && row.limit) return `${amountText(row.used)}/${amountText(row.limit)}`;
  if (row.used) return `${amountText(row.used)} 已用`;
  if (row.flag !== void 0) return row.flag ? "已启用" : "已停用";
  return "";
}
/** "12.3K (1.20K) 输入 · 2.10K 输出", with cached input only when it is non-zero. */
function sessionTokensText(tokens) {
  const cached = tokens.cachedInput > 0 ? ` (${formatTokens(tokens.cachedInput)})` : "";
  return `${formatTokens(tokens.input)}${cached} 输入 · ${formatTokens(tokens.output)} 输出`;
}
/** A model's cache hit can be low once it read this many input tokens. */
var LOW_CACHE_MIN_INPUT_TOKENS = 2e5;
/** A cache hit below this share is low. */
var LOW_CACHE_HIT_BELOW = 0.5;
/**
 * The cache hit of `tokens`; undefined without input tokens, or without cache reads and cache
 * writes (the provider reports no cache numbers).
 */
function cacheHit(tokens) {
  const allInput = tokens.input + tokens.cacheRead + tokens.cacheWrite;
  if (allInput <= 0 || tokens.cacheRead + tokens.cacheWrite <= 0) return void 0;
  const share = tokens.cacheRead / allInput;
  const judged = allInput >= LOW_CACHE_MIN_INPUT_TOKENS;
  return {
    share,
    text: `${Math.floor((tokens.cacheRead * 100) / allInput)}%`,
    judged,
    low: judged && share < LOW_CACHE_HIT_BELOW,
  };
}
/**
 * `text` cut to `width` terminal columns with "…" ("Copilot…", not "Copilot …"), else padded
 * to it. Wide characters count two columns and are never split.
 */
function fit(text, width) {
  if (width <= 0) return "";
  return padEndColumns(
    columnsOf(text) > width ? `${sliceColumns(text, width - 1).trimEnd()}…` : text,
    width,
  );
}
// src/core/errors.ts
function formatWait(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 6e4));
  return minutes < 60 ? `${minutes}m` : `${Math.ceil(minutes / 60)}h`;
}
/** The short words every surface shows for an error, for example "重新登录". */
function describeError(error, providerLabel, nowMs) {
  switch (error.code) {
    case "not_configured":
      return "未配置";
    case "login_expired":
      return "重新登录";
    case "no_plan":
      return "无有效套餐";
    case "rate_limited":
      return error.retryAtMs !== void 0 && error.retryAtMs > nowMs
        ? `已限流，${formatWait(error.retryAtMs - nowMs)} 后重试`
        : "已限流";
    case "timeout":
      return "请求超时";
    case "network":
      return `无法连接 ${providerLabel}`;
    case "provider_error":
      return error.status === void 0 ? "服务商错误" : `服务商错误 ${error.status}`;
    case "bad_response":
      return "响应异常";
    case "no_data":
      return "暂无数据";
    case "local_tool":
      return error.missing
        ? `${error.tool ?? "本地工具"} 未找到`
        : `${error.tool ?? "本地工具"} 运行失败`;
    case "internal":
      return "无法读取";
  }
}
// src/core/pace.ts
/** Within this many percentage points of even use counts as on track. */
var ON_TRACK_POINTS = 5;
/** Before this share of the window has passed, the pace so far says too little for a run-out time. */
var MIN_ELAPSED_SHARE = 0.1;
/** When the row's window started and ends: its own start, else the reset minus the window's length. */
function windowSpan(row) {
  const endMs = Date.parse(row.resetsAt ?? "");
  if (!Number.isFinite(endMs)) return void 0;
  const ownStartMs = Date.parse(row.windowStartedAt ?? "");
  const lengthMs = row.window ? WINDOWS[row.window].lengthMs : void 0;
  const startMs = Number.isFinite(ownStartMs) ? ownStartMs : endMs - (lengthMs ?? NaN);
  return startMs < endMs
    ? {
        startMs,
        endMs,
      }
    : void 0;
}
/** The pace of a row with a percent and a known window; undefined for every other row. */
function paceOf(row, nowMs) {
  const span = windowSpan(row);
  if (row.percentRemaining === void 0 || !span) return void 0;
  if (nowMs < span.startMs || nowMs >= span.endMs) return void 0;
  const lengthMs = span.endMs - span.startMs;
  const elapsedMs = nowMs - span.startMs;
  const evenLeft = ((span.endMs - nowMs) / lengthMs) * 100;
  const left = Math.max(0, Math.min(100, row.percentRemaining));
  if (left > evenLeft + ON_TRACK_POINTS)
    return {
      evenLeft,
      kind: "spare",
    };
  if (left >= evenLeft - ON_TRACK_POINTS)
    return {
      evenLeft,
      kind: "on_track",
    };
  if (elapsedMs < lengthMs * MIN_ELAPSED_SHARE)
    return {
      evenLeft,
      kind: "fast",
      early: true,
    };
  if (left === 0)
    return {
      evenLeft,
      kind: "fast",
    };
  return {
    evenLeft,
    kind: "fast",
    runsOutInMs: (left / (100 - left)) * elapsedMs,
  };
}
// src/view/row-facts.ts
/**
 * What a place shows of one quota row: its name, its percent or value, its reset time, its pace
 * words and where even use would be; and the words for a provider's last error. Places only lay
 * these facts out (widths, bars, colors). Where places differ on purpose, the difference is an
 * option of `Place`, never a rule of their own. Pure.
 */
function nameOf(item, group, place) {
  const { window } = item.row;
  if (place.names === "label" || !window) return item.label;
  const short = WINDOWS[window].short;
  if (place.words.rowNames === "full" || item.named) return item.label;
  if (item.row.id.startsWith("google-agy-acp.gemini.")) return `Gem ${short}`;
  if (item.row.id.startsWith("google-agy-acp.claude_gpt.")) return `C/G ${short}`;
  return group.rows.some(
    (other) => other !== item && other.row.window && WINDOWS[other.row.window].short === short,
  )
    ? item.label
    : short;
}
/** The time share starts a reset text in the "percent" style: "/91% 4d". */
var SHARE_MARK = "/";
/** Whether `reset` starts with the time share, so it goes right after the percent. */
function joinsPercent(reset) {
  return reset.startsWith(SHARE_MARK);
}
/**
 * `reset` after a percent with `gap` between them; with no gap before the time share, which
 * reads as one with the percent ("58%/91% 4d"). "" without a reset.
 */
function afterPercent(reset, gap) {
  if (!reset) return "";
  return joinsPercent(reset) ? reset : `${gap}${reset}`;
}
/** `reset` where no percent comes right before it: the time share without its "/" ("91% 4d"). */
function resetAlone(reset) {
  return joinsPercent(reset) ? reset.slice(1) : reset;
}
/** The time style of a reset style for pace words: "percent" writes them in the short style. */
function durationStyle(times) {
  return times === "percent" ? "short" : times;
}
/** The share of the window's time left, or used when `words.percent` is "used": "/91%". */
function timeShare(pace, words) {
  const share = words.percent === "used" ? 100 - pace.evenLeft : pace.evenLeft;
  return `${SHARE_MARK}${Math.round(share)}%`;
}
/** "余量充足", "符合预期", "消耗快于补充", or "2h 10m 后耗尽". */
function paceWords(pace, times, words) {
  if (pace.kind === "spare") return "余量充足";
  if (pace.kind === "on_track") return "符合预期";
  if (pace.runsOutInMs === void 0) return "消耗快于补充";
  return `${formatDuration(pace.runsOutInMs, times, words.resetDecimals)} 后耗尽`;
}
function showsPace(pace, shown) {
  if (shown === "all") return true;
  if (shown === "fast") return pace.kind === "fast";
  return shown === "runsOut" && pace.runsOutInMs !== void 0;
}
/** `item`, one of `group`'s rows, as `place` shows it. */
function rowFacts(item, group, place) {
  const { row } = item;
  const { words, nowMs } = place;
  const budget =
    row.id === "opencode.monthly" && row.type === "budget" && row.used && row.limit
      ? `${amountText(row.used)} / ${amountText(row.limit).replace(/\.00$/u, "")}`
      : void 0;
  const name = budget && !item.named ? "预算" : nameOf(item, group, place);
  const percent = budget && place.names === "words" ? void 0 : row.percentRemaining;
  if (percent === void 0)
    return {
      id: row.id,
      name,
      value: budget ?? rowValueText(row, place.codexCredits),
      reset: "",
      shortReset: "",
    };
  const withWord =
    place.percent === "words" || (place.percent === "usedWord" && words.percent === "used");
  const times = place.times ?? words.reset;
  const resetMs = Date.parse(row.resetsAt ?? "");
  const resetIn = (style) =>
    Number.isFinite(resetMs) ? formatDuration(resetMs - nowMs, style, words.resetDecimals) : "";
  const pace = paceOf(row, nowMs);
  const percentStyleTime = Number.isFinite(resetMs) ? largestUnit(resetMs - nowMs) : "";
  const reset =
    times !== "percent"
      ? resetIn(times)
      : pace
        ? `${timeShare(pace, words)} ${percentStyleTime}`
        : percentStyleTime;
  const level = pace && paceLevel(pace, percent);
  return {
    id: row.id,
    name,
    percent,
    ...(level ? { paceLevel: level } : {}),
    value: budget ?? percentText(words, percent, withWord),
    reset,
    shortReset: resetIn("short"),
    ...(place.evenUse && pace ? { evenLeft: pace.evenLeft } : {}),
    ...(pace && showsPace(pace, place.pace)
      ? {
          pace: {
            words: paceWords(pace, durationStyle(times), words),
            fast: pace.kind === "fast",
          },
        }
      : {}),
  };
}
/** The words for a group's last error ("Sign in again"); undefined when its last check worked. */
function errorWords(group, nowMs) {
  if (group.name === "Claude API" && group.error?.code === "not_configured")
    return "请设置 ANTHROPIC_CONSOLE_ORGANIZATION";
  return group.error ? describeError(group.error, group.name, nowMs) : void 0;
}
/** Retained credit balances stay visible alongside a failed refresh warning. */
function retainedStatusBalance(row, error) {
  return row && ["openai.codex_credits", "anthropic-api.balance"].includes(row.id) && error
    ? `${row.value} (${error})`
    : void 0;
}
// src/view/select.ts
/** Split already visible, ordered groups into runs with normal provider spacing inside each.
 * Only start a new run when its first visible account arrives, skipping empty sections. */
function sidebarItems(groups, order, providerId) {
  const sections = /* @__PURE__ */ new Map();
  let section = 0;
  for (const id of order)
    if (id === "---") section++;
    else sections.set(id, section);
  const items = [];
  let previous = 0;
  for (const group of groups) {
    const current = sections.get(providerId(group)) ?? section;
    if (current !== previous) items.push({ kind: "divider" });
    const last = items.at(-1);
    if (last?.kind === "providers") last.groups.push(group);
    else
      items.push({
        kind: "providers",
        groups: [group],
      });
    previous = current;
  }
  return items;
}
function visibleRow(row, names) {
  const name = names[row.id];
  return {
    row,
    label: name ?? row.label,
    named: name !== void 0,
  };
}
/** A multi-account provider can serve several OpenCode providers at once. */
function isCurrentGroup(snapshot, group) {
  if (!snapshot.currentModelProviderIds?.includes(group.providerId)) return false;
  if (!group.providerId.startsWith("ext-")) return true;
  return snapshot.currentModelRowPrefixes?.[group.providerId]?.includes(`${group.id}.`) ?? false;
}
/** Compact surfaces may omit the plan, but CLI quota must still name its source, including after a login alias. */
function compactName(group) {
  if (group.providerId.startsWith("ext-")) return group.title;
  if (group.providerId === "openai" && /(?:^| \()Codex CLI(?:, |\)$|$)/u.test(group.account ?? ""))
    return group.id.endsWith(".codex_credits") ? `${group.name} (Codex CLI)` : "Codex CLI";
  return group.name;
}
/** Keep distinguishing plans when two accounts would otherwise share a title.
 * Reserve original labels too, since a collision can put either one back. */
function withoutPlans(provider, groups) {
  if (provider.providerId === "quota-providers" || provider.providerId.startsWith("ext-"))
    return groups;
  const aliases = new Map(provider.rows.map((row) => [row.account, row.accountWithoutPlan]));
  return groups.map((group) => {
    const account = aliases.get(group.account);
    if (!account) return group;
    return groups.some(
      (other) =>
        other !== group && (other.account === account || aliases.get(other.account) === account),
    )
      ? group
      : {
          ...group,
          account,
          title: `${group.name} (${account})`,
        };
  });
}
/** `ids` first in the given order, then the rest in their own order. */
function ordered(items, idOf, order) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return items
    .map((item, index) => ({
      item,
      index,
      rank: rank.get(idOf(item)) ?? order.length + index,
    }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item);
}
/**
 * A provider's rows, one group per account in the order the accounts first appear. The
 * provider's last error shows once, on its first shown group: the one the collapsed sidebar,
 * the status line and the big bar show first. A failed check can't be told apart by account
 * (a custom source that failed has none), so the other accounts keep their rows without it.
 */
function groupsOf(provider, rows) {
  if (provider.providerId.startsWith("ext-")) {
    const groups = /* @__PURE__ */ new Map();
    for (const item of rows) {
      const { id, account } = item.row;
      const prefix = id.slice(0, id.lastIndexOf("."));
      let group = groups.get(prefix);
      if (!group) {
        group = {
          id: prefix,
          providerId: provider.providerId,
          name: provider.label,
          account,
          title: account ? `${provider.label} (${account})` : provider.label,
          rows: [],
          unchecked: false,
        };
        groups.set(prefix, group);
      }
      group.rows.push(item);
    }
    const accounts = [...groups.values()];
    if (provider.error && accounts[0]) accounts[0].error = provider.error;
    return accounts;
  }
  const accounts = [...new Set(provider.rows.map((row) => row.account))];
  if (accounts.length === 0) accounts.push(void 0);
  const several = accounts.length > 1;
  const unchecked = provider.checkedAtMs === void 0 && provider.rows.length === 0;
  const group = (account, own) => ({
    id: several && account !== void 0 ? `${provider.providerId} (${account})` : provider.providerId,
    providerId: provider.providerId,
    title: account ? `${provider.label} (${account})` : provider.label,
    name: provider.label,
    ...(account === void 0 ? {} : { account }),
    rows: own,
    unchecked,
  });
  const groups = accounts
    .map((account) =>
      group(
        account,
        rows.filter((item) => item.row.account === account),
      ),
    )
    .filter((item) => provider.rows.length === 0 || item.rows.length > 0);
  if (!provider.error) return groups;
  const [first = group(several ? void 0 : accounts[0], []), ...rest] = groups;
  return [
    {
      ...first,
      error: provider.error,
    },
    ...rest,
  ];
}
/**
 * The providers and rows `surface` shows, in order, with your row names: the toast's on toasts,
 * the sidebar's everywhere else.
 */
function visibleGroups(snapshot, settings, surface, words, resets) {
  const shown = settings[surface];
  const names = settings[surface === "toast" ? "toast" : "sidebar"].names ?? {};
  const hidden = new Set(shown.hidden);
  if (resets?.format === "off") hidden.add("openai.reset_credits");
  const currentModel = words.onlyCurrentModel ? snapshot.currentModelProviderIds : void 0;
  const rowPrefixes = words.onlyCurrentModel ? snapshot.currentModelRowPrefixes : void 0;
  const groups = ordered(snapshot.providers, (provider) => provider.providerId, shown.providerOrder)
    .filter(
      (provider) =>
        !hidden.has(provider.providerId) &&
        (currentModel === void 0 || currentModel.includes(provider.providerId)),
    )
    .flatMap((provider) => {
      const prefixes = rowPrefixes?.[provider.providerId];
      const accounts = groupsOf(
        provider,
        ordered(provider.rows, (row) => row.id, shown.rowOrder[provider.providerId] ?? [])
          .filter((row) => !hidden.has(row.id))
          .filter(
            (row) => prefixes === void 0 || prefixes.some((prefix) => row.id.startsWith(prefix)),
          )
          .filter((row) => words.detail === "detailed" || row.prominence === "primary")
          .map((row) =>
            visibleRow(
              resets && row.id === "openai.reset_credits"
                ? {
                    ...row,
                    text: resetCreditText(
                      row,
                      resets.format,
                      resets.separator,
                      words,
                      resets.nowMs,
                    ),
                  }
                : row,
              names,
            ),
          ),
      );
      return shown.showPlan === false ? withoutPlans(provider, accounts) : accounts;
    });
  const canUnwrap = (group) => {
    if (!group.account || group.error) return false;
    const name = group.account.toLowerCase();
    return !groups.some(
      (other) =>
        other !== group &&
        (other.name.toLowerCase() === name ||
          other.title.toLowerCase() === name ||
          (other.providerId === "quota-providers" && other.account?.toLowerCase() === name)),
    );
  };
  const customCandidates =
    words.customProviderPrefix !== false
      ? groups.filter((group) => group.id === "quota-providers")
      : groups.filter((group) => group.providerId === "quota-providers");
  for (const custom of customCandidates.filter(canUnwrap)) {
    custom.name = custom.account;
    custom.title = custom.account;
    delete custom.account;
  }
  return groups;
}
/**
 * The window a group shows in the collapsed sidebar or the status line, and the one its Settings
 * ‹ › shows: its provider's own pick; else the pick for all providers when one of its rows with a
 * percent has that window; else "lowest" (where `pickRow` would fall back anyway).
 */
function windowFor(windows, group) {
  const all = windows["*"];
  const hasAll = group.rows.some(
    ({ row }) => row.percentRemaining !== void 0 && row.window === all,
  );
  return windows[group.providerId] ?? (all !== void 0 && hasAll ? all : "lowest");
}
/**
 * The one row a group shows in the collapsed sidebar and the status line: the preferred
 * window's row; with "lowest", or when the group has no row of that window, the row with the
 * least left; else the first row.
 */
function pickRow(group, choice = "lowest") {
  const withPercent = group.rows.filter((item) => item.row.percentRemaining !== void 0);
  const preferred = withPercent.find((item) => choice !== "lowest" && item.row.window === choice);
  if (preferred) return preferred;
  const primary = withPercent.filter((item) => item.row.prominence === "primary");
  return (
    [...(primary.length > 0 ? primary : withPercent)].sort(
      (a, b) => a.row.percentRemaining - b.row.percentRemaining,
    )[0] ?? group.rows[0]
  );
}
/** Keep the independent Codex balance beside the chosen window on the status line.
 * Rows already carry surface hiding, ordering and custom names. */
function statusGroups(groups, windows) {
  return groups.flatMap((group) => {
    const credits = group.rows.find(({ row }) => row.id === "openai.codex_credits");
    if (!credits) return [group];
    const creditGroup = {
      ...group,
      id: `${group.id}.codex_credits`,
      name: credits.label,
      title: group.account ? `${credits.label} (${group.account})` : credits.label,
      rows: [credits],
    };
    const providerError = groups.find(
      (other) => other.providerId === group.providerId && other.error,
    )?.error;
    if (providerError) creditGroup.error = providerError;
    if (pickRow(group, windowFor(windows, group)) === credits) return [creditGroup];
    return [group, creditGroup];
  });
}
// src/view/text.ts
/** `segments` with the row's level by pace on each one that follows the bar color. */
function withPaceLevel(segments, paceLevel) {
  if (!paceLevel) return segments;
  return segments.map((segment) =>
    segment.percent === void 0
      ? segment
      : {
          ...segment,
          paceLevel,
        },
  );
}
function lineText(line) {
  return line.segments.map((segment) => segment.text).join("");
}
/**
 * The start of a row without a bar: its name, cut to `most` columns, then spaces up to the bar
 * column, or 2 after a name that reaches it.
 */
function valueRowStart(indent, name, most, barColumn) {
  const text = `${" ".repeat(indent)}${columnsOf(name) > most ? fit(name, most) : name}`;
  const gap = barColumn - columnsOf(text);
  return `${text}${" ".repeat(gap >= 1 ? gap : 2)}`;
}
/** Where even use would be, the ┃ mark in a bar. */
var EVEN_USE_MARK = "┃";
/** A bar's cells at the least for the even-use mark; a shorter bar has none. */
var EVEN_USE_MIN_CELLS = 3;
/**
 * A bar in two parts: the share the words show in its level color, then the rest. The fill is
 * the percent left, or the percent used when `words.percent` is "used", so it matches the number
 * beside it. With `evenLeft`, the percent even use would leave now (`core/pace.ts`), the ┃ mark
 * takes the place of the cell where even use would be, in the row labels' color; a bar under 3
 * cells gets no mark. Segments keep the percent left, so their colors and levels never change
 * with the words.
 */
function barSegments(shape, percent, width, evenLeft, words) {
  const [filled, empty] = barParts(shape, shownPercent(words, percent), width);
  const bar = [
    {
      text: filled,
      role: "bar",
      percent,
    },
    {
      text: empty,
      role: "empty",
      percent,
    },
  ];
  if (evenLeft === void 0 || shape === "none" || width < EVEN_USE_MIN_CELLS) return bar;
  const cell = evenUseCell(shownEvenLeft(words, evenLeft), width);
  const mark = roundedBar(shape) ? Math.max(1, Math.min(width - 2, cell)) : cell;
  const marked = [];
  let start = 0;
  for (const segment of bar) {
    const cells = [...segment.text];
    const at = mark - start;
    start += cells.length;
    if (at < 0 || at >= cells.length) {
      marked.push(segment);
      continue;
    }
    marked.push(
      {
        ...segment,
        text: cells.slice(0, at).join(""),
      },
      {
        text: EVEN_USE_MARK,
        role: "label",
      },
      {
        ...segment,
        text: cells.slice(at + 1).join(""),
      },
    );
  }
  return marked.filter((segment) => segment.text !== "");
}
/** The words after a group's title: its error, or "not checked yet" before the first check. */
function groupState(group, nowMs) {
  const error = errorWords(group, nowMs);
  if (error)
    return {
      text: error,
      role: "error",
    };
  if (group.unchecked)
    return {
      text: "尚未检查",
      role: "value",
    };
}
/**
 * How the sidebar, the collapsed sidebar, the status line and the toasts show rows: named by
 * `words.rowNames`, with the even-use mark when the layout draws it, and "runs out in …" when
 * the place shows it.
 */
function alwaysOnPlace$1(input, percent) {
  return {
    words: input.words,
    nowMs: input.nowMs,
    names: "words",
    percent,
    codexCredits: "compact",
    evenUse: input.layout.evenUse,
    pace: input.runsOut ? "runsOut" : void 0,
  };
}
/** The facts of every row of each group. */
function groupFacts(groups, place) {
  return groups.map((group) => ({
    group,
    rows: group.rows.map((item) => rowFacts(item, group, place)),
  }));
}
/** Marks rows kept from an earlier check when there is no room for the error's words. */
var ERROR_MARK = "⚠";
/** Cuts the segments so their text fits in `width` terminal columns. */
function cut(segments, width) {
  const clipped = [];
  let room = width;
  for (const segment of segments) {
    if (room <= 0) break;
    const text = columnsOf(segment.text) > room ? fit(segment.text, room) : segment.text;
    clipped.push({
      ...segment,
      text,
    });
    room -= columnsOf(text);
  }
  return clipped;
}
/**
 * Cuts the segments so their text fits in `width` terminal columns. An error never goes
 * away: when not even the start of its words fits, the line ends in " ⚠" instead.
 */
function clip(segments, width) {
  const clipped = cut(segments, width);
  const error = segments.find((segment) => segment.role === "error");
  if (!error) return clipped;
  const kept = clipped.find((segment) => segment.role === "error");
  const mark = ` ${ERROR_MARK}`;
  if ((kept && /[\p{L}\p{N}]|⚠/u.test(kept.text)) || width < columnsOf(mark)) return clipped;
  return [
    ...cut(
      segments.filter((segment) => segment !== error),
      width - columnsOf(mark),
    ),
    {
      ...error,
      text: mark,
    },
  ];
}
/** §4.1: the expanded panel's title, with the percent's word its rows leave out: "▼ 配额 剩余". */
function sidebarTitle(words) {
  const word = percentWord(words);
  return word ? `▼ 配额 ${word}` : "▼ 配额";
}
/**
 * A group's title line: the provider's name in bold and its account, then (`withState`) its
 * error or "not checked yet" after two spaces. Cut to `width` columns.
 */
function groupLine(group, nowMs, width, withState) {
  const state = withState ? groupState(group, nowMs) : void 0;
  return {
    id: group.providerId,
    segments: clip(
      [
        {
          text: group.name,
          role: "provider",
          bold: true,
        },
        ...(group.account
          ? [
              {
                text: ` (${group.account})`,
                role: "account",
              },
            ]
          : []),
        ...(state
          ? [
              {
                ...state,
                text: `  ${state.text}`,
              },
            ]
          : []),
      ],
      width,
    ),
  };
}
/** "Session  12.3K (1.20K) in · 2.10K out", or without cached input, cut to `width` columns. */
function sessionLine(tokens, width) {
  return {
    id: "session",
    segments: clip(
      [
        {
          text: "会话",
          role: "label",
          bold: true,
        },
        {
          text: `  ${sessionTokensText(tokens)}`,
          role: "value",
        },
      ],
      width,
    ),
  };
}
/**
 * "⚠ low cache: 35% (claude-sonnet-5)" for the model with the lowest cache hit among those
 * whose cache hit is low (`cacheHit`), its name cut to fit `width`; undefined when none is.
 */
function lowCacheLine(models, width) {
  let worst;
  for (const model of models) {
    const hit = cacheHit(model);
    if (!hit?.low) continue;
    if (!worst || hit.share < worst.hit.share)
      worst = {
        modelID: model.modelID,
        hit,
      };
  }
  if (!worst) return void 0;
  const start = `⚠ 缓存命中率低：${worst.hit.text}`;
  const nameRoom = width - columnsOf(start) - 3;
  const name = worst.modelID;
  return {
    id: "session",
    segments: clip(
      [
        {
          text:
            nameRoom >= 2
              ? `${start} (${fit(name, Math.min(columnsOf(name), nameRoom)).trimEnd()})`
              : start,
          role: "warning",
        },
      ],
      width,
    ),
  };
}
/** A toast bar's cells at the least; with less room the row has no bar. */
var TOAST_BAR_MIN = 3;
/** A grouped toast's row indent, its name column and its bar at the most. */
var GROUPED_INDENT = 2;
var GROUPED_NAME_MAX = 9;
var GROUPED_BAR_MAX = 20;
/** The segments without the spaces at the end of their line. */
function trimEnd(segments) {
  const trimmed = [...segments];
  while (trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1];
    const text = last.text.trimEnd();
    if (text) {
      trimmed[trimmed.length - 1] = {
        ...last,
        text,
      };
      break;
    }
    trimmed.pop();
  }
  return trimmed;
}
/** "runs out in 2h" at `column`, or further left so it ends inside `room`. */
function runsOutLine(id, runsOut, column, room) {
  const indent = Math.max(0, Math.min(column, room - columnsOf(runsOut)));
  return {
    id,
    segments: clip(
      [
        {
          text: `${" ".repeat(indent)}${runsOut}`,
          role: "warning",
        },
      ],
      room,
    ),
  };
}
/**
 * The grouped toast: a line per provider account with its error, then its rows indented 2:
 * the name, a bar in the room the other columns leave (at most 20 cells), the percent and the
 * reset time. "runs out in" goes under the row at the bar's column. The name column fits the
 * longest name next to a bar; a row without a bar starts its value there, or 2 columns after a
 * longer name.
 */
function groupedToastLines(input) {
  const { nowMs, room, layout } = input;
  const word = percentWord(input.words);
  const percentWidth = 4 + (word ? word.length + 1 : 0);
  const named = groupFacts(input.groups, alwaysOnPlace$1(input, "number"));
  const items = named.flatMap(({ rows }) => rows);
  const resetWidth = Math.max(0, ...items.map((row) => columnsOf(row.reset)));
  const nameWidth = Math.min(
    GROUPED_NAME_MAX,
    Math.max(0, ...items.filter((row) => row.percent !== void 0).map((row) => columnsOf(row.name))),
  );
  const barColumn = GROUPED_INDENT + nameWidth + 1;
  const fixed = barColumn + 1 + percentWidth + (resetWidth > 0 ? 2 + resetWidth : 0);
  const barWidth = layout.bar === "none" ? 0 : Math.min(GROUPED_BAR_MAX, room - fixed);
  const withBar = barWidth >= TOAST_BAR_MIN;
  const rowLines = (row) => {
    const { percent } = row;
    if (percent === void 0) {
      const start = valueRowStart(
        GROUPED_INDENT,
        row.name,
        row.id === "openai.codex_credits" ? columnsOf(row.name) : GROUPED_NAME_MAX,
        barColumn,
      );
      const value = {
        text: row.value,
        role: "value",
      };
      return [
        {
          id: row.id,
          segments: clip(
            [
              {
                text: start,
                role: "label",
              },
              value,
            ],
            room,
          ),
        },
      ];
    }
    const name = `${" ".repeat(GROUPED_INDENT)}${fit(row.name, nameWidth)} `;
    const number = row.value.padStart(4);
    const segments = withPaceLevel(
      [
        {
          text: name,
          role: "label",
          percent,
        },
        ...(withBar ? barSegments(layout.bar, percent, barWidth, row.evenLeft, input.words) : []),
        {
          text: `${withBar ? " " : ""}${word ? `${number} ${word}` : number}`,
          role: "percent",
          percent,
        },
        ...(row.reset
          ? [
              {
                text: afterPercent(row.reset, "  "),
                role: "reset",
                percent,
              },
            ]
          : []),
      ],
      row.paceLevel,
    );
    const line = {
      id: row.id,
      segments: clip(segments, room),
    };
    return row.pace ? [line, runsOutLine(row.id, row.pace.words, barColumn, room)] : [line];
  };
  const lines = named.flatMap(({ group, rows }) => [
    groupLine(group, nowMs, room, true),
    ...rows.flatMap(rowLines),
  ]);
  return input.sessionTokens ? [...lines, sessionLine(input.sessionTokens, room)] : lines;
}
/**
 * `left` at the start of a line `room` columns wide and `right` at its end; `left` is cut with
 * "…" when both don't fit.
 */
function spread(left, right, room) {
  const leftRoom = room - columnsOf(right.text) - 1;
  if (leftRoom < 1)
    return clip(
      [
        left,
        {
          ...right,
          text: ` ${right.text}`,
        },
      ],
      room,
    );
  const leftText = columnsOf(left.text) > leftRoom ? fit(left.text, leftRoom) : left.text;
  const gap = " ".repeat(room - columnsOf(leftText) - columnsOf(right.text));
  return [
    {
      ...left,
      text: leftText,
    },
    {
      ...right,
      text: `${gap}${right.text}`,
    },
  ];
}
/**
 * The detailed toast (v5's look): an empty line between providers, the provider's name, its
 * error under it, then per row its name with the reset time at the right, and a bar as wide
 * as the toast with the percent at the right. "runs out in" goes under the bar.
 */
function detailedToastLines(input) {
  const { nowMs, room, layout } = input;
  const named = groupFacts(input.groups, alwaysOnPlace$1(input, "words"));
  const percents = named.flatMap(({ rows }) =>
    rows.flatMap((row) => (row.percent === void 0 ? [] : [row.value])),
  );
  const percentWidth = Math.max(0, ...percents.map(columnsOf));
  const barWidth = layout.bar === "none" ? 0 : room - 2 - percentWidth;
  const rowLines = (row) => {
    const { percent } = row;
    const name = {
      text: row.name,
      role: "label",
      percent,
    };
    if (percent === void 0) {
      const value = {
        text: row.value,
        role: "value",
      };
      return [
        {
          id: row.id,
          segments: spread(name, value, room),
        },
      ];
    }
    const percentWords = row.value.padStart(percentWidth);
    const bar =
      barWidth >= TOAST_BAR_MIN
        ? [
            ...barSegments(layout.bar, percent, barWidth, row.evenLeft, input.words),
            {
              text: `  ${percentWords}`,
              role: "percent",
              percent,
            },
          ]
        : [
            {
              text: percentWords.padStart(room),
              role: "percent",
              percent,
            },
          ];
    const nameLine = row.reset
      ? spread(
          name,
          {
            text: resetAlone(row.reset),
            role: "reset",
            percent,
          },
          room,
        )
      : clip([name], room);
    return [
      {
        id: row.id,
        segments: withPaceLevel(nameLine, row.paceLevel),
      },
      {
        id: row.id,
        segments: withPaceLevel(clip(bar, room), row.paceLevel),
      },
      ...(row.pace ? [runsOutLine(row.id, row.pace.words, 0, room)] : []),
    ];
  };
  const blank = {
    id: "",
    segments: [],
  };
  const lines = named.flatMap(({ group, rows }, index) => {
    const state = groupState(group, nowMs);
    return [
      ...(index > 0 ? [blank] : []),
      groupLine(group, nowMs, room, false),
      ...(state
        ? [
            {
              id: group.providerId,
              segments: clip([state], room),
            },
          ]
        : []),
      ...rows.flatMap(rowLines),
    ];
  });
  if (!input.sessionTokens) return lines;
  const session = spread(
    {
      text: "会话",
      role: "label",
      bold: true,
    },
    {
      text: sessionTokensText(input.sessionTokens),
      role: "value",
    },
    room,
  );
  return [
    ...lines,
    ...(lines.length > 0 ? [blank] : []),
    {
      id: "session",
      segments: session,
    },
  ];
}
/** §4.4: a quota toast's lines in its layout, none wider than `room` columns. */
function toastLines(input) {
  return (
    input.toastLayout === "detailed" ? detailedToastLines(input) : groupedToastLines(input)
  ).map((line) => ({
    ...line,
    segments: trimEnd(line.segments),
  }));
}
/**
 * A quota toast's rows as sentences for a window, which draws text in a proportional font and
 * may join lines: one per provider account, "Claude (work): 5h 80% left 2h 14m · Weekly 60% left
 * 3.2d.", its error or "not checked yet" first, then the session's tokens. No padding or bars.
 */
function toastSentences(input) {
  const sentences = groupFacts(input.groups, alwaysOnPlace$1(input, "words")).flatMap(
    ({ group, rows }) => {
      const state = groupState(group, input.nowMs);
      const parts = [
        ...(state ? [state.text] : []),
        ...rows.map((row) =>
          [row.name, `${row.value}${afterPercent(row.reset, " ")}`, row.pace?.words]
            .filter(Boolean)
            .join(" "),
        ),
      ];
      return parts.length > 0 ? [`${group.title}: ${parts.join(" · ")}.`] : [];
    },
  );
  return input.sessionTokens
    ? [...sentences, `会话：${sessionTokensText(input.sessionTokens)}.`]
    : sentences;
}
/** What every surface draws from: its rows, and its section's "runs out in …" switch. */
function surfaceInput(surface, snapshot, settings, nowMs) {
  const resets =
    surface === "toast"
      ? void 0
      : {
          format: settings[surface === "collapsed" ? "sidebar" : surface].resetCredits,
          separator: settings.layout.separator,
          nowMs,
        };
  return {
    groups: visibleGroups(snapshot, settings, surface, settings.words, resets),
    layout: settings.layout,
    words: settings.words,
    nowMs,
    runsOut: settings[surface].runsOut,
  };
}
/** §4.4: what a quota toast lays out (`toastLines`): its rows, then the tokens when it shows them. */
function toastInput(snapshot, settings, view) {
  return {
    ...surfaceInput("toast", snapshot, settings, view.nowMs),
    colors: settings.colors,
    toastLayout: settings.toast.layout,
    room: view.width,
    sessionTokens: settings.toast.sessionTokens ? snapshot.sessionTokens : void 0,
  };
}
// src/gui/surfaces-model.ts
/**
 * Where a row's bar fills to and where its even-use mark sits, in percent of the bar's width:
 * the share the words show, as `barSegments` draws the TUI's bars. With `words.percent` "used"
 * both read from the left by the share used; the mark is undefined when the row has none.
 */
function barPositions(words, row) {
  const fill = shownPercent(words, row.percent ?? 0);
  if (row.evenLeft === void 0) return { fill };
  return {
    fill,
    even: shownEvenLeft(words, row.evenLeft),
  };
}
/** The longest low-cache line: the model's name is cut to fit it. */
var LOW_CACHE_WIDTH = 48;
/** How the always-on surfaces show rows, as `view/text.ts` shows them in the TUI. */
function alwaysOnPlace(settings, nowMs, percent, pace) {
  return {
    words: settings.words,
    nowMs,
    names: "words",
    percent,
    codexCredits: "compact",
    evenUse: settings.layout.evenUse,
    pace,
  };
}
function surfaceRow(settings, facts) {
  if (facts.percent === void 0) return facts;
  return {
    ...facts,
    level: barLevel(settings.colors, facts.percent, facts.paceLevel),
  };
}
function surfaceGroup(groups, group, nowMs) {
  const error = errorWords(group, nowMs);
  const accounts = new Set(
    groups.filter((other) => other.providerId === group.providerId).map((other) => other.account),
  ).size;
  return {
    id: group.id,
    providerId: group.providerId,
    name: group.name,
    title: accounts > 1 ? group.title : compactName(group),
    ...(group.account === void 0 ? {} : { account: group.account }),
    ...(error === void 0 ? {} : { error }),
    unchecked: group.unchecked,
  };
}
/** The open Quota panel: the sidebar's providers and rows, then the session's tokens. */
function panelView(snapshot, settings, nowMs) {
  const place = alwaysOnPlace(
    settings,
    nowMs,
    "number",
    settings.sidebar.runsOut ? "runsOut" : void 0,
  );
  const shown = visibleGroups(snapshot, settings, "sidebar", settings.words, {
    format: settings.sidebar.resetCredits,
    separator: settings.layout.separator,
    nowMs,
  });
  const groups = shown.map((group) => ({
    ...surfaceGroup(shown, group, nowMs),
    rows: group.rows.map((item) => surfaceRow(settings, rowFacts(item, group, place))),
  }));
  const tokens = settings.sidebar.sessionTokens ? snapshot.sessionTokens : void 0;
  if (!tokens) return { groups };
  const lowCache = lowCacheLine(tokens.models ?? [], LOW_CACHE_WIDTH);
  return {
    groups,
    session: sessionTokensText(tokens),
    ...(lowCache ? { lowCache: lineText(lowCache) } : {}),
  };
}
/**
 * The one-row surfaces' providers (`collapsed`: the folded panel and the titlebar pill;
 * `statusLine`: the composer pill), each with the row its window setting picks, its percent as
 * the collapsed sidebar and the status line write it, and "runs out in" when that surface shows
 * it. `place` changes the percent and pace words, as the status line's "one" detail does.
 */
function pickedGroups(snapshot, settings, surface, nowMs, place = {}) {
  const pace = "pace" in place ? place.pace : settings[surface].runsOut ? "runsOut" : void 0;
  const rowPlace = alwaysOnPlace(settings, nowMs, place.percent ?? "usedWord", pace);
  const shown = visibleGroups(snapshot, settings, surface, settings.words, {
    format: settings[surface === "collapsed" ? "sidebar" : surface].resetCredits,
    separator: settings.layout.separator,
    nowMs,
  });
  return (surface === "statusLine" ? statusGroups(shown, settings.statusLine.window) : shown).map(
    (group) => {
      const picked = pickRow(group, windowFor(settings[surface].window, group));
      const base = surfaceGroup(shown, group, nowMs);
      if (!picked) return base;
      const row = surfaceRow(settings, rowFacts(picked, group, rowPlace));
      if (surface === "collapsed")
        return {
          ...base,
          row,
        };
      const credits = group.rows.find((item) => item.row.id === "openai.reset_credits");
      if (!credits?.row.amount)
        return {
          ...base,
          row,
        };
      const value = `${credits.label} ${credits.row.text}`;
      if (picked === credits)
        return {
          ...base,
          row: {
            ...row,
            value,
          },
          valueSeparator: settings.layout.separator,
        };
      if (row.percent !== void 0) row.value += settings.layout.separator + value;
      return {
        ...base,
        row,
      };
    },
  );
}
/**
 * The provider of the session's current model as the composer pill shows it: the first such
 * provider the status line shows, with the row its window setting picks, its percent with its
 * word, and every pace word.
 * Undefined when the snapshot doesn't say which providers serve the model, or none of them shows.
 */
function currentModelPick(snapshot, settings, nowMs) {
  const current = snapshot.currentModelProviderIds;
  if (!current || current.length === 0) return void 0;
  return pickedGroups(snapshot, settings, "statusLine", nowMs, {
    percent: "words",
    pace: "all",
  }).find((group) => isCurrentGroup(snapshot, group));
}
/**
 * "Claude 30%": a one-row surface's text for a group, with its row's name when `withName`, then
 * its error or `unchecked` when it has no percent, then its pace words in parentheses.
 */
function pickedText(group, unchecked, withName = false) {
  const { row } = group;
  const name = withName && row?.percent !== void 0 ? `${group.title} ${row.name}` : group.title;
  if (!row || row.percent === void 0) {
    const state =
      retainedStatusBalance(row, group.error) ??
      group.error ??
      (group.unchecked ? unchecked : row?.value);
    const separator = group.error || group.unchecked ? " " : (group.valueSeparator ?? " ");
    return state ? name + separator + state : name;
  }
  const pace = row.pace ? ` (${row.pace.words})` : "";
  return `${name} ${row.value}${pace}`;
}
/**
 * When `statusLine.strip` is on, the bottom strip shows on Home if `statusLine.home` is on.
 * In a session it shows when the status line is on and `statusLine.withSidePanel` lets it show
 * next to the Quota tab, or the tab is not on screen. The TUI's `statusLine.withSidebar` does not
 * apply here.
 */
function statusStripShows(settings, where) {
  if (!settings.statusLine.strip) return false;
  if (where.home) return settings.statusLine.home;
  if (!settings.statusLine.show) return false;
  return settings.statusLine.withSidePanel || !(where.panelOnScreen && settings.sidebar.show);
}
/** The pill above the message box shows: the status line is on and `statusLine.composerPill` is. */
function composerPillShows(settings) {
  return settings.statusLine.show && settings.statusLine.composerPill;
}
var STRIP_DETAILS = ["full", "bar", "reset", "numbers"];
/**
 * The bottom strip's providers for its room in pixels, as `statusLayout` lays out the TUI's
 * status line in columns: the most detail that fits every provider ("numbers" when none does),
 * or the detail the setting fixes, then the providers that fit from `start`, keeping room for
 * the "‹" and "+N ›" buttons. The first of them always shows, cut at the strip's edge. Before
 * the strip has measured anything (`room` 0), every provider shows in full.
 */
function stripLayout(input) {
  const total = input.widths.full.length;
  const room = input.room > 0 ? input.room : Number.POSITIVE_INFINITY;
  const sum = (detail) =>
    input.widths[detail].reduce((all, width) => all + width, 0) +
    Math.max(0, total - 1) * input.separator;
  const detail =
    input.detail !== "auto"
      ? input.detail
      : (STRIP_DETAILS.find((candidate) => sum(candidate) <= room) ?? "numbers");
  if (total === 0)
    return {
      detail,
      start: 0,
      count: 0,
      hiddenAfter: 0,
    };
  const start = Math.max(0, Math.min(input.start, total - 1));
  let used = start > 0 ? input.previous : 0;
  let count = 0;
  for (let index = start; index < total; index++) {
    const width = (input.widths[detail][index] ?? 0) + (count > 0 ? input.separator : 0);
    const marker = index < total - 1 ? input.next : 0;
    if (used + width + marker > room) break;
    count++;
    used += width;
  }
  count = Math.max(1, count);
  return {
    detail,
    start,
    count,
    hiddenAfter: total - start - count,
  };
}
/** The composer pill's tone for a row's level. */
function levelTone(level) {
  if (level === "good") return "success";
  if (level === "warning") return "warning";
  return level === "low" ? "danger" : void 0;
}
/** A group's tone: "danger" when its check failed, else its row's level. */
function groupTone(group) {
  return group.error !== void 0 ? "danger" : levelTone(group.row?.level);
}
var HEX = /^#[0-9a-f]{6}$/iu;
/** Resolve fixed colors and bar aliases before the host maps a name to its theme. */
function surfaceColor(settings, role, percent = 100, paceLevel) {
  const choice = role === "bar" ? "bar" : (settings.colors[role] ?? ROLE_THEME[role]);
  if (choice === "bar") {
    const level = barLevel(settings.colors, percent, paceLevel);
    const fixed = settings.colors[level];
    return !fixed || fixed === "bar" || (fixed.startsWith("#") && !HEX.test(fixed))
      ? ROLE_THEME[level]
      : fixed;
  }
  return choice.startsWith("#") && !HEX.test(choice) ? "text" : choice;
}
// src/rune/theme.ts
var ui = require("@opencode/ui");
var tokens = {
  text: "text-strong",
  muted: "text-weak",
  accent: "text-interactive",
  green: "status-success",
  yellow: "status-warning",
  red: "status-danger-strong",
  blue: "status-info",
};
function ink(settings, role, row) {
  const color = surfaceColor(settings, role, row?.percent, row?.paceLevel);
  return color.startsWith("#") ? ui.hex(color) : tokens[color];
}
var body = {
  size: 12,
  lineHeight: 17.4,
  tabular: true,
};
// src/rune/controls.ts
function createEditors(ctx, refresh) {
  const fields = /* @__PURE__ */ new Map();
  const spare = [];
  const rendered = /* @__PURE__ */ new Set();
  function release(key, field) {
    for (const connection of field.connections) connection.Disconnect();
    fields.delete(key);
    spare.push(field.editor);
  }
  function detach() {
    for (const [key, field] of fields) release(key, field);
    rendered.clear();
  }
  function bind(key, initial, change, submit) {
    rendered.add(key);
    let field = fields.get(key);
    if (!field) {
      const reused = spare.pop();
      if (reused?.Focused()) reused.Blur();
      const editor = reused ?? ctx.CreateEditor(initial);
      const created = {
        editor,
        change,
        connections: [],
      };
      created.connections.push(
        editor.Changed.Connect((text) => created.change(text)),
        editor.Submitted.Connect((text) => {
          created.change(text);
          created.submit?.();
        }),
        editor.FocusChanged.Connect(refresh),
      );
      fields.set(key, created);
      field = created;
      if (submit)
        Promise.resolve().then(() => {
          if (fields.get(key) === created) editor.Focus();
        });
    }
    const { editor } = field;
    if (!editor.Focused() && editor.Text() !== initial) {
      field.change = () => {};
      editor.SetText(initial);
    }
    field.change = change;
    field.submit = submit;
    return editor;
  }
  return {
    field(key, label, text, change, invalid = false, placeholder, inline) {
      return ui.field({
        key,
        label,
        editor: bind(key, text, change, inline?.submit),
        invalid,
        placeholder,
        w: inline?.width ?? 132,
        shrink: true,
        minW: 0,
      });
    },
    version: () => Array.from(fields.values(), (field) => field.editor.Version()).join(","),
    render(build) {
      rendered.clear();
      const page = build();
      for (const [key, field] of fields) if (!rendered.has(key)) release(key, field);
      return page;
    },
    detach,
    dispose() {
      detach();
      spare.length = 0;
    },
  };
}
// src/gui/limits-model.ts
/** The settings the window reads: the snapshot's words and settings values, else the defaults. */
function displayOf(snapshot, preview) {
  const settings = preview ?? settingsFromValues(snapshot?.settings?.values ?? {});
  const { levelBy, warningBelow, lowBelow } = settings.colors;
  const { hidden, providerOrder, rowOrder, names } = settings.sidebar;
  const empty = {
    hidden: [],
    providerOrder: [],
    rowOrder: {},
  };
  return {
    words: preview?.words ?? snapshot?.words ?? DEFAULT_WORDS,
    colors: {
      levelBy,
      warningBelow: Math.max(lowBelow, warningBelow),
      lowBelow,
    },
    evenUse: settings.layout.evenUse,
    rows: {
      sidebar: {
        hidden,
        providerOrder,
        rowOrder,
        names,
      },
      collapsed: empty,
      statusLine: empty,
      toast: empty,
    },
  };
}
/**
 * The cards of the Limits view, in the sidebar's order; with `providerId`, that provider's only.
 * Nothing the sidebar hides is left out here: the window shows every provider and row.
 */
function limitCards(snapshot, display, nowMs, providerId) {
  const { words } = display;
  const rows = {
    ...display.rows,
    sidebar: {
      ...display.rows.sidebar,
      hidden: [],
      showPlan: true,
    },
  };
  const place = {
    words,
    nowMs,
    names: "label",
    percent: "words",
    ...(words.reset === "percent" ? { times: "short" } : {}),
    evenUse: display.evenUse,
    pace: "all",
  };
  return visibleGroups(snapshot, rows, "sidebar", words)
    .filter((group) => providerId === void 0 || group.providerId === providerId)
    .map((group) => {
      const error = errorWords(group, nowMs);
      const checked = checkedAgoText(
        snapshot.providers.find((provider) => provider.providerId === group.providerId)?.okAtMs,
        nowMs,
      );
      return {
        id: group.id,
        providerId: group.providerId,
        name: group.name,
        ...(group.account === void 0 ? {} : { account: group.account }),
        ...(error === void 0 ? {} : { error }),
        ...(checked === void 0 ? {} : { checked }),
        current: isCurrentGroup(snapshot, group),
        rows: group.rows.flatMap((item) => {
          const facts = rowFacts(item, group, place);
          if (facts.percent === void 0 && item.row.resetCreditExpiries?.length && item.row.amount)
            return [
              {
                ...facts,
                value: amountText(item.row.amount),
              },
              ...item.row.resetCreditExpiries.map((iso, index) => ({
                id: `${item.row.id}.expiry.${index}`,
                name: "Expires",
                value: localExpiry(iso),
                reset: "",
                shortReset: "",
              })),
            ];
          if (facts.percent === void 0) return facts;
          const resetsAtMs = Date.parse(item.row.resetsAt ?? "");
          return {
            ...facts,
            level: barLevel(display.colors, facts.percent, facts.paceLevel),
            ...(Number.isFinite(resetsAtMs) ? { resetsAtMs } : {}),
          };
        }),
      };
    });
}
/** The providers the Limits view can filter by, in the snapshot's order: [id, name]. */
function limitProviders(snapshot) {
  return snapshot.providers.map((provider) => [provider.providerId, provider.label]);
}
/** The session's tokens, when the snapshot has them (it does for a watched session). */
function sessionStrip(snapshot, words) {
  const tokens = snapshot.sessionTokens;
  if (!tokens) return void 0;
  return {
    tree: words.sessionTokens === "tree",
    input: formatTokens(tokens.input),
    cached: formatTokens(tokens.cachedInput),
    output: formatTokens(tokens.output),
  };
}
// src/lib/provider-registration.ts
var AGY_ROW_KEYS = [
  "gemini.weekly",
  "gemini.five_hour",
  "claude_gpt.weekly",
  "claude_gpt.five_hour",
  "*.weekly",
  "*.five_hour",
];
// src/lib/provider-metadata.ts
var REGISTRATIONS = [
  {
    id: "anthropic",
    label: "Anthropic",
    runtimeIds: ["anthropic", "claude-code", "claude-agent"],
    synonyms: ["claude", "claude-code"],
    groupBrands: ["Claude"],
    rowKeys: ["five_hour", "weekly", "weekly_fable", "extra_usage"],
  },
  {
    id: "copilot",
    label: "Copilot",
    runtimeIds: ["copilot", "github-copilot", "copilot-chat", "github-copilot-chat"],
    synonyms: ["github-copilot", "copilot-chat", "github-copilot-chat"],
    rowKeys: ["allowance", "additional_budget"],
  },
  {
    id: "openai",
    label: "OpenAI",
    runtimeIds: ["openai", "chatgpt", "codex"],
    synonyms: [],
    rowKeys: [
      "five_hour",
      "weekly",
      "monthly",
      "code_review",
      "codex_credits",
      "reset_credits",
      "status",
    ],
  },
  {
    id: "anthropic-api",
    label: "Claude API",
    runtimeIds: ["anthropic", "claude-code", "claude-agent"],
    synonyms: [],
    rowKeys: ["balance"],
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    runtimeIds: ["openrouter"],
    synonyms: [],
    rowKeys: ["key"],
  },
  {
    id: "cursor",
    label: "Cursor",
    runtimeIds: ["cursor", "cursor-acp"],
    synonyms: ["cursor-acp", "open-cursor", "@rama_nigg/open-cursor"],
    liveLocalUsage: true,
    rowKeys: ["api", "auto_composer"],
  },
  {
    id: "commandcode",
    label: "Command Code",
    runtimeIds: ["commandcode"],
    synonyms: [],
    rowKeys: ["five_hour", "weekly"],
    apiKey: {
      envVars: ["CMD_API_KEY"],
      providerKeys: ["commandcode"],
    },
  },
  {
    id: "alibaba-coding-plan",
    label: "Alibaba Coding Plan",
    runtimeIds: ["alibaba-coding-plan", "alibaba-coding-plan-cn", "alibaba", "alibaba-cn"],
    synonyms: ["alibaba", "alibaba-coding-plan-cn"],
    rowKeys: ["five_hour", "weekly", "monthly"],
  },
  {
    id: "alibaba-token-plan",
    label: "Alibaba Token Plan",
    runtimeIds: ["alibaba-token-plan", "alibaba-token-plan-cn"],
    synonyms: ["alibaba-token-plan-cn"],
    rowKeys: ["personal.monthly", "personal.weekly", "personal.five_hour", "personal.*", "team.*"],
  },
  {
    id: "google-gemini-cli",
    label: "Gemini CLI",
    runtimeIds: ["google-gemini-cli", "gemini-cli", "gemini", "opencode-gemini-auth", "google"],
    synonyms: ["gemini-cli", "google-gemini", "opencode-gemini-auth", "gemini"],
    rowKeys: ["pro", "flash", "flash_lite", "model.*"],
  },
  {
    id: "google-agy",
    label: "Google AGY",
    runtimeIds: ["google-agy", "opencode-agy-auth", "google-agy-auth", "agy"],
    synonyms: ["opencode-agy-auth", "google-agy-auth", "agy"],
    groupBrands: ["Google AGY", "AGY"],
    rowKeys: AGY_ROW_KEYS,
  },
  {
    id: "google-agy-acp",
    label: "Google AGY (ACP)",
    runtimeIds: ["google-agy-acp", "antigravity-acp"],
    synonyms: ["antigravity-acp"],
    rowKeys: AGY_ROW_KEYS,
  },
  {
    id: "google-ai-plan",
    label: "Google AI Plan",
    runtimeIds: ["google-ai-plan"],
    synonyms: ["google-ai-ultra"],
    rowKeys: ["monthly"],
  },
  {
    id: "zai",
    label: "Z.ai",
    runtimeIds: ["zai", "glm", "zai-coding-plan"],
    synonyms: [],
    rowKeys: ["five_hour", "weekly", "mcp"],
    apiKey: {
      envVars: ["ZAI_API_KEY", "ZAI_CODING_PLAN_API_KEY"],
      providerKeys: ["zai", "zai-coding-plan", "glm"],
      authKeys: ["zai-coding-plan"],
    },
  },
  {
    id: "zhipu",
    label: "Zhipu",
    runtimeIds: ["zhipu", "glm-coding-plan", "zhipu-coding-plan", "zhipuai-coding-plan"],
    synonyms: ["glm-coding-plan", "zhipu-coding-plan", "zhipuai-coding-plan"],
    rowKeys: ["five_hour", "weekly", "mcp"],
    apiKey: {
      envVars: ["ZHIPU_API_KEY", "ZHIPU_CODING_PLAN_API_KEY"],
      providerKeys: ["zhipu", "zhipu-coding-plan", "zhipuai-coding-plan", "glm-coding-plan"],
      authKeys: ["zhipu-coding-plan", "zhipuai-coding-plan"],
    },
  },
  {
    id: "minimax-coding-plan",
    label: "MiniMax Token Plan",
    runtimeIds: ["minimax-coding-plan", "minimax"],
    synonyms: ["minimax"],
    rowKeys: ["five_hour", "weekly"],
    apiKey: {
      displayName: "MiniMax",
      envVars: ["MINIMAX_CODING_PLAN_API_KEY", "MINIMAX_API_KEY"],
      providerKeys: ["minimax-coding-plan", "minimax"],
      authKeys: ["minimax-coding-plan"],
    },
  },
  {
    id: "minimax-china-coding-plan",
    label: "MiniMax Token Plan (CN)",
    labelAliases: ["minimax-cn-coding-plan"],
    runtimeIds: [
      "minimax-china-coding-plan",
      "minimax-cn-coding-plan",
      "minimax-cn",
      "minimax-china",
    ],
    synonyms: ["minimax-cn", "minimax-china", "minimax-cn-coding-plan"],
    groupBrands: ["MiniMax Token Plan (CN)", "MiniMax Token Plan"],
    rowKeys: ["five_hour", "weekly"],
    apiKey: {
      displayName: "MiniMax",
      envVars: ["MINIMAX_CHINA_CODING_PLAN_API_KEY"],
      providerKeys: [
        "minimax-china-coding-plan",
        "minimax-cn-coding-plan",
        "minimax-cn",
        "minimax-china",
      ],
      authKeys: ["minimax-china-coding-plan", "minimax-cn-coding-plan"],
    },
  },
  {
    id: "kimi-code-plan-global",
    label: "Kimi Code",
    runtimeIds: ["kimi-code-plan-global"],
    synonyms: [],
    rowKeys: ["weekly", "limit.*"],
    apiKey: {
      displayName: "Kimi",
      envVars: ["KIMI_GLOBAL_API_KEY"],
      providerKeys: ["kimi-code-plan-global"],
    },
  },
  {
    id: "kimi-code-plan-cn",
    label: "Kimi Code (CN)",
    labelAliases: ["kimi-code"],
    runtimeIds: ["kimi-code-plan-cn", "kimi-for-coding", "kimi", "kimi-code"],
    synonyms: ["kimi", "kimi-for-code", "kimi-code", "kimi-for-coding"],
    groupBrands: ["Kimi Code (CN)", "Kimi Code"],
    rowKeys: ["weekly", "limit.*"],
    apiKey: {
      displayName: "Kimi",
      envVars: ["KIMI_CN_API_KEY", "KIMI_API_KEY", "KIMI_CODE_API_KEY"],
      providerKeys: ["kimi-code-plan-cn", "kimi-for-coding", "kimi-code", "kimi"],
    },
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    runtimeIds: ["deepseek"],
    synonyms: ["deep-seek"],
    rowKeys: ["total_balance.*", "granted_balance.*", "topped_up_balance.*", "available"],
    apiKey: {
      envVars: ["DEEPSEEK_API_KEY"],
      providerKeys: ["deepseek"],
      skipBrokenLogins: true,
    },
  },
  {
    id: "xai",
    label: "xAI",
    runtimeIds: ["xai"],
    synonyms: [],
    rowKeys: ["credits"],
  },
  {
    id: "xiaomi",
    label: "Xiaomi MiMo",
    runtimeIds: [
      "xiaomi",
      "xiaomi-token-plan-cn",
      "xiaomi-token-plan-ams",
      "xiaomi-token-plan-sgp",
    ],
    synonyms: ["xiaomi-token-plan-cn", "xiaomi-token-plan-ams", "xiaomi-token-plan-sgp"],
    rowKeys: ["monthly_tokens", "total_balance", "cash_balance", "gift_balance"],
  },
  {
    id: "opencode-go",
    label: "OpenCode Go",
    runtimeIds: ["opencode-go"],
    synonyms: ["opencode-go-subscription"],
    rowKeys: ["five_hour", "weekly", "monthly"],
    apiKey: {
      envVars: ["OPENCODE_API_KEY"],
      providerKeys: ["opencode-go", "opencode"],
      keyLoginsOnly: true,
      unsupportedTypeError: "OpenCode Go auth entry has unsupported type",
    },
  },
  {
    id: "opencode",
    label: "OpenCode Zen",
    runtimeIds: ["opencode", "opencode-zen"],
    synonyms: ["opencode-zen"],
    rowKeys: ["monthly", "balance", "auto_reload"],
  },
  {
    id: "ollama-cloud",
    label: "Ollama Cloud",
    runtimeIds: ["ollama-cloud"],
    synonyms: [],
    rowKeys: ["session", "weekly", "monthly", "purchased"],
    apiKey: {
      envVars: ["OLLAMA_API_KEY"],
      providerKeys: ["ollama-cloud"],
      skipBrokenLogins: true,
    },
  },
  {
    id: "quota-providers",
    label: "Custom providers",
    runtimeIds: [],
    synonyms: [],
    rowKeys: ["custom.*.*"],
  },
];
new Set(REGISTRATIONS.map(({ id }) => id));
function catalogEntry(source) {
  return {
    label: source.label,
    labelAliases: [...(source.labelAliases ?? [])],
    runtimeIds: [...source.runtimeIds],
    synonyms: [...source.synonyms],
  };
}
/** Every provider in registration order. */
var QUOTA_PROVIDER_CATALOG = Object.fromEntries(
  REGISTRATIONS.map((source) => [source.id, catalogEntry(source)]),
);
var CATALOG = Object.entries(QUOTA_PROVIDER_CATALOG);
Object.fromEntries(CATALOG.map(([id, entry]) => [id, entry.runtimeIds]));
Object.fromEntries(REGISTRATIONS.map(({ id, rowKeys }) => [id, rowKeys]));
Object.fromEntries(REGISTRATIONS.map(({ id, label, groupBrands }) => [id, groupBrands ?? [label]]));
/** Labels by provider id and by label alias. */
var LABELS = Object.fromEntries(
  CATALOG.flatMap(([id, entry]) => [id, ...entry.labelAliases].map((name) => [name, entry.label])),
);
var SYNONYMS = Object.fromEntries(
  CATALOG.flatMap(([id, entry]) => entry.synonyms.map((synonym) => [synonym, id])),
);
new Set(REGISTRATIONS.filter((s) => s.liveLocalUsage).map((s) => s.id));
/** Trimmed, lowercase, and a synonym ("claude") turned into its provider id ("anthropic"). */
function normalizeQuotaProviderId(id) {
  const normalized = id.trim().toLowerCase();
  return SYNONYMS[normalized] ?? normalized;
}
/** The provider's label; an unknown id is shown as given. */
function getQuotaProviderDisplayLabel(id) {
  return LABELS[normalizeQuotaProviderId(id)] ?? id;
}
// src/view/usage.ts
/** The report's rows in the mode's order: the report's own (most cost first), or most tokens. */
function inModeOrder(rows, mode) {
  return mode === "cost" ? rows : [...rows].sort((a, b) => b.tokens - a.tokens);
}
/**
 * A provider's name in the usage view: OpenCode's name for that exact id (a report's
 * `providerNames`), like "GitHub Copilot" for "github-copilot"; else, for an id OpenCode
 * doesn't list, the plugin's label for it, else the id itself.
 */
function usageProviderName(providerID, openCodeNames = {}) {
  return Object.hasOwn(openCodeNames, providerID)
    ? openCodeNames[providerID]
    : getQuotaProviderDisplayLabel(providerID);
}
/**
 * The models of the model breakdown, in its order: `usageView`'s `modelLines` are their rows.
 */
function breakdownModels(report, mode) {
  return inModeOrder(
    report.models.filter((row) => row.tokens > 0),
    mode,
  );
}
// src/gui/usage-model.ts
var WINDOW_RANGES = ["today", "24h", "7d", "30d", "90d", "all", "between"];
/**
 * The question for `choice`; undefined when it can't be asked: a session scope without a session,
 * or "between" without two dates in order. A session scope counts the whole session.
 */
function usageQuery(choice) {
  if (choice.scope !== "all") {
    if (!choice.sessionID) return void 0;
    const query = {
      range: "session",
      sessionID: choice.sessionID,
    };
    return choice.scope === "session"
      ? {
          ...query,
          subagents: false,
        }
      : query;
  }
  if (choice.range !== "between") return { range: choice.range };
  const { from, to } = choice;
  if (!parseCalendarDate(from) || !parseCalendarDate(to) || to < from) return void 0;
  return {
    range: "between",
    from,
    to,
  };
}
var TYPES = ["input", "cacheRead", "cacheWrite", "output"];
function share(part, whole) {
  return whole > 0 ? part / whole : 0;
}
function emptyByType() {
  return {
    input: 0,
    cacheRead: 0,
    cacheWrite: 0,
    output: 0,
  };
}
function sumByType(rows) {
  const sum = emptyByType();
  for (const row of rows) for (const type of TYPES) sum[type] += row[type];
  return sum;
}
/** A model's key: unique in a report. */
function modelKey(model) {
  return `${model.providerID}\n${model.modelID}`;
}
/** Each provider's series color, by its place in the report. */
function providerColors(report) {
  return new Map(report.providers.map((row, index) => [row.providerID, Math.min(index, 5)]));
}
/** The providers the views can filter by, in the report's order: [id, name]. */
function usageProviders(report) {
  return report.providers.map((row) => [
    row.providerID,
    usageProviderName(row.providerID, report.providerNames),
  ]);
}
function modelsOf(report, providerID) {
  return report.models.filter((row) => providerID === void 0 || row.providerID === providerID);
}
function dailyValues(report, models, mode) {
  const byDate = /* @__PURE__ */ new Map();
  for (const model of models)
    for (const day of model.days) {
      const value = mode === "cost" ? day.costUsd : day.tokens;
      byDate.set(day.date, (byDate.get(day.date) ?? 0) + value);
    }
  return report.days.map((day) => byDate.get(day.date) ?? 0);
}
/** The chart of `models`, one series per provider, the biggest at the bottom. */
function chartOf(report, models, mode) {
  const colors = providerColors(report);
  const series = report.providers
    .map((row) => row.providerID)
    .filter((id) => models.some((model) => model.providerID === id))
    .map((id) => ({
      providerID: id,
      name: usageProviderName(id, report.providerNames),
      color: colors.get(id) ?? 5,
      values: dailyValues(
        report,
        models.filter((model) => model.providerID === id),
        mode,
      ),
    }));
  return {
    dates: report.days.map((day) => day.date),
    series,
  };
}
/** The view of `report` in `mode`; with `providerID`, of that provider only. */
function usageView(report, mode, providerID) {
  const models = modelsOf(report, providerID);
  const colors = providerColors(report);
  const tokensByType = sumByType(models.map((model) => model.tokensByType));
  const costByType = sumByType(models.map((model) => model.costByType));
  const costUsd = models.reduce((sum, model) => sum + model.costUsd, 0);
  const processed = models.reduce((sum, model) => sum + model.tokens, 0);
  const unpriced = models.reduce((sum, model) => sum + model.unpricedTokens, 0);
  const total = mode === "cost" ? costUsd : processed;
  const picked = report.providers.filter(
    (row) => providerID === void 0 || row.providerID === providerID,
  );
  const rows = mode === "cost" ? picked : [...picked].sort((a, b) => b.tokens - a.tokens);
  return {
    mode,
    total,
    costUsd,
    sessions: providerID === void 0 ? report.totals.sessions : (rows[0]?.sessions ?? 0),
    requests: providerID === void 0 ? report.totals.requests : (rows[0]?.requests ?? 0),
    providers: rows.map((row) => ({
      providerID: row.providerID,
      name: usageProviderName(row.providerID, report.providerNames),
      color: colors.get(row.providerID) ?? 5,
      costUsd: row.costUsd,
      tokens: row.tokens,
      share: share(mode === "cost" ? row.costUsd : row.tokens, total),
      sessions: row.sessions,
      unpricedTokens: row.unpricedTokens,
    })),
    tokens: {
      processed,
      cachedInput: tokensByType.cacheRead,
      uncachedInput: tokensByType.input + tokensByType.cacheWrite,
      output: tokensByType.output,
    },
    byType: mode === "cost" ? costByType : tokensByType,
    ...(providerID === void 0 ? { cacheSavingsUsd: report.totals.cacheSavingsUsd } : {}),
    unpricedShare: share(unpriced, processed),
    chart: chartOf(report, models, mode),
  };
}
/** A model's name, with its provider when more than one provider serves that model id. */
function modelName(report, model) {
  return report.models.filter((row) => row.modelID === model.modelID).length > 1
    ? `${model.providerID}/${model.modelID}`
    : model.modelID;
}
/**
 * The breakdown's rows: models and providers most first in the mode, days newest first and
 * only those with tokens. Shares are of the view's total.
 */
function breakdownRows(report, mode, by, providerID) {
  const view = usageView(report, mode, providerID);
  const valueOf = (row) => (mode === "cost" ? row.costUsd : row.tokens);
  if (by === "model") {
    const colors = providerColors(report);
    return breakdownModels(report, mode)
      .filter((model) => providerID === void 0 || model.providerID === providerID)
      .map((model) => {
        const cache = cacheHit(model.tokensByType);
        return {
          key: modelKey(model),
          name: modelName(report, model),
          color: colors.get(model.providerID) ?? 5,
          value: valueOf(model),
          costUsd: model.costUsd,
          tokens: model.tokens,
          share: share(valueOf(model), view.total),
          priced: model.priced,
          ...(cache ? { cache } : {}),
        };
      });
  }
  if (by === "provider")
    return view.providers.map((row) => ({
      key: row.providerID,
      name: row.name,
      color: row.color,
      value: valueOf(row),
      costUsd: row.costUsd,
      tokens: row.tokens,
      share: row.share,
      priced: !(row.tokens > 0 && row.unpricedTokens >= row.tokens),
    }));
  const models = modelsOf(report, providerID);
  const costs = dailyValues(report, models, "cost");
  const tokens = dailyValues(report, models, "tokens");
  const pricedDates = new Set(
    models.flatMap((model) =>
      model.days.filter((day) => day.priced && day.tokens > 0).map((day) => day.date),
    ),
  );
  return report.days
    .map((day, index) => {
      const row = {
        costUsd: costs[index] ?? 0,
        tokens: tokens[index] ?? 0,
      };
      return {
        key: day.date,
        name: day.date,
        value: valueOf(row),
        ...row,
        share: share(valueOf(row), view.total),
        priced: pricedDates.has(day.date),
      };
    })
    .filter((row) => row.tokens > 0)
    .reverse();
}
/** The model popup's numbers for the model with `key`; undefined when the report lacks it. */
function modelDetail(report, mode, key, providerID) {
  const model = report.models.find((row) => modelKey(row) === key);
  if (!model) return void 0;
  const view = usageView(report, mode, providerID);
  const cache = cacheHit(model.tokensByType);
  return {
    model,
    name: modelName(report, model),
    providerName: usageProviderName(model.providerID, report.providerNames),
    color: providerColors(report).get(model.providerID) ?? 5,
    share: share(mode === "cost" ? model.costUsd : model.tokens, view.total),
    ...(model.priced && model.tokens > 0
      ? { perMillionUsd: (model.costUsd / model.tokens) * 1e6 }
      : {}),
    ...(cache ? { cache } : {}),
    chart: chartOf(report, [model], mode),
  };
}
/** The top of a chart's value axis: the smallest 1, 2 or 5 times a power of ten at or above `max`. */
function niceMax(max) {
  if (!(max > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = max / power;
  return (step <= 1 ? 1 : step <= 2 ? 2 : step <= 5 ? 5 : 10) * power;
}
/** The highest stacked total of any day. */
function chartMax(chart) {
  return Math.max(
    0,
    ...chart.dates.map((_, index) =>
      chart.series.reduce((sum, series) => sum + (series.values[index] ?? 0), 0),
    ),
  );
}
/** The by-type parts as shares of their sum, in the order input, cache read, cache write, output. */
function typeShares(byType) {
  const sum = TYPES.reduce((total, type) => total + byType[type], 0);
  return TYPES.map((type) => ({
    type,
    value: byType[type],
    share: share(byType[type], sum),
  }));
}
function points(text) {
  let width = columnsOf(text) * 8;
  for (const char of text) {
    if (" .:il,|".includes(char)) width -= 4;
    if ("WMmw%".includes(char)) width += 4;
  }
  return Math.max(0, width);
}
function details(group) {
  const { name, account, row, error } = group;
  return [name, account, row?.name, row?.value, row?.reset, row?.pace?.words, error]
    .filter(Boolean)
    .join(" · ");
}
function trackWidth(settings, room) {
  const cap = settings.layout.barWidth;
  return cap === "fill" ? room : Math.min(room, cap * 8);
}
function track(settings, row, room, large = false) {
  const w = trackWidth(settings, room);
  const shape = settings.layout.bar;
  if (w < 4 || row.percent === void 0 || shape === "none") return null;
  const { fill, even } = barPositions(settings.words, row);
  const h = shape === "line" ? 2 : large ? 8 : 6;
  const color = ink(settings, "bar", row);
  const empty = ink(settings, "empty", row);
  const layers = [];
  const segmented = shape === "squares" || shape === "dots";
  const radius = roundedBar(shape) ? h / 2 : 1;
  if (segmented) {
    const size = Math.min(w, h);
    const count = Math.floor((w + 2) / (size + 2));
    const filled = Math.round((count * fill) / 100);
    const step = count > 1 ? (w - size) / (count - 1) : 0;
    for (let i = 0; i < count; i++)
      layers.push(
        ui.box({
          w: size,
          h: size,
          radius: shape === "dots" ? size / 2 : 1,
          pin: {
            left: count === 1 ? (w - size) / 2 : i * step,
            top: (h - size) / 2,
          },
          fill: i < filled ? color : empty,
        }),
      );
  } else {
    const filled = Math.round((w * fill) / 100);
    if (filled)
      layers.push(
        ui.box({
          w: filled,
          h,
          radius,
          pin: {
            left: 0,
            top: 0,
          },
          fill: color,
          opacity: shape === "shades" || shape === "rounded-shades" ? 0.65 : 1,
        }),
      );
  }
  const markerHeight = large ? 14 : 10;
  if (even !== void 0)
    layers.push(
      ui.box({
        w: 2,
        h: markerHeight,
        radius: 1,
        pin: {
          left: Math.max(1, Math.min(w - 3, Math.round((w * even) / 100) - 1)),
          top: (h - markerHeight) / 2,
        },
        fill: ink(settings, "label", row),
        ...(large
          ? {
              outline: "surface-1",
              outlineWidth: 1,
            }
          : {}),
      }),
    );
  return ui.box(
    segmented
      ? {
          w,
          h,
        }
      : {
          w,
          h,
          radius,
          fill: empty,
        },
    layers,
  );
}
var GAP$1 = 6;
/** One grid for a whole panel or card. Headings and second lines never enter the measurement. */
function grid(rows, width, large = false) {
  let label = 0;
  let value = 0;
  let reset = 0;
  for (const row of rows) {
    label = Math.max(label, points(row.name));
    if (row.percent === void 0) continue;
    value = Math.max(value, points(row.value));
    if (!large) reset = Math.max(reset, points(row.reset));
  }
  const rest = width - value - reset - (reset ? 3 : 2) * GAP$1;
  label = Math.max(0, Math.min(label, Math.floor(width * 0.4), rest - 30));
  return {
    label,
    value,
    reset,
    room: Math.max(0, rest - label),
    large,
  };
}
function quotaRow(settings, row, sizes, resetAt, decorate = (_, node) => node) {
  const { label, room, value, reset, large } = sizes;
  const fields = [
    decorate(
      "label",
      ui.text(row.name, {
        ...body,
        w: label,
        truncate: true,
        noWrap: true,
        help: row.name,
        color: ink(settings, "label", row),
      }),
    ),
  ];
  if (row.percent === void 0)
    fields.push(
      decorate(
        "value",
        ui.text(row.value, {
          ...body,
          grow: 1,
          minW: 0,
          shrink: true,
          truncate: true,
          help: row.value,
          color: ink(settings, "value", row),
        }),
      ),
    );
  else {
    const bar = track(settings, row, room, large);
    fields.push(
      decorate(
        "bar",
        bar && trackWidth(settings, room) === room
          ? bar
          : ui.row(
              {
                w: room,
                align: "center",
              },
              bar ? [bar] : [],
            ),
      ),
    );
    const number = decorate(
      "percent",
      ui.text(row.value, {
        ...body,
        w: value,
        textAlign: "end",
        noWrap: true,
        color: ink(settings, "percent", row),
      }),
    );
    fields.push(number);
    if (reset) {
      const joined = joinsPercent(row.reset);
      const time = decorate(
        "reset",
        ui.text(row.reset, {
          ...body,
          w: reset + (joined ? GAP$1 : 0),
          textAlign: settings.words.reset === "percent" ? "start" : "end",
          noWrap: true,
          color: ink(settings, "reset", row),
        }),
      );
      if (joined) fields[fields.length - 1] = ui.row({ gap: 0 }, [number, time]);
      else fields.push(time);
    }
  }
  const line = ui.row(
    {
      w: "full",
      align: "center",
      gap: GAP$1,
      py: 2,
    },
    fields,
  );
  const below = [];
  if (large && row.percent !== void 0)
    below.push(
      ui.text(resetAt ?? en["limits.noReset"], {
        size: 11.5,
        tabular: true,
        color: ink(settings, "reset", row),
      }),
    );
  if (row.pace)
    below.push(
      decorate(
        "runsOut",
        ui.text(row.pace.words, {
          size: 11.5,
          color: ink(settings, row.pace.fast ? "warning" : "reset", row),
        }),
      ),
    );
  return below.length
    ? ui.col({ w: "full" }, [
        line,
        ui.row(
          {
            pl: label + GAP$1,
            w: "full",
            gap: 6,
            wrap: true,
            justify: "between",
          },
          below,
        ),
      ])
    : line;
}
// src/rune/limits.ts
var raised = {
  border: "border-weak",
  borderWidth: 1,
  radius: 12,
  fill: "surface-1",
  px: 14,
};
function legend(display, settings) {
  const { colors, words } = display;
  const limit = (left) =>
    en[words.percent === "used" ? "legend.above" : "legend.below"].replace(
      "{{percent}}",
      percentText(words, left, true),
    );
  const pace = colors.levelBy === "pace";
  const warning = en[pace ? "legend.warningPace" : "legend.warning"];
  const low = en[pace ? "legend.lowPace" : "legend.low"];
  return ui.row(
    {
      w: "full",
      wrap: true,
      gap: 12,
    },
    [
      ui.text("● " + en["legend.good"], {
        ...body,
        color: ink(settings, "good"),
      }),
      ui.text("▲ " + warning.replace("{{limit}}", limit(colors.warningBelow)), {
        ...body,
        color: ink(settings, "warning"),
      }),
      ui.text("■ " + low.replace("{{limit}}", limit(colors.lowBelow)), {
        ...body,
        color: ink(settings, "low"),
      }),
      ...(display.evenUse && settings.layout.bar !== "none"
        ? [
            ui.text("┃ " + en["legend.evenUse"], {
              ...body,
              color: ink(settings, "label"),
            }),
          ]
        : []),
    ],
  );
}
function cardView(card, settings, width, i18n) {
  const inner = width - 2 * raised.px;
  const heading = [
    ui.text(card.name, {
      size: 14,
      weight: "semibold",
      color: ink(settings, "provider"),
    }),
  ];
  if (card.account)
    heading.push(
      ui.row(
        {
          px: 7,
          py: 1,
          radius: 10,
          fill: "surface-2",
          maxW: inner,
          help: card.account,
        },
        [
          ui.text(card.account, {
            size: 11,
            truncate: true,
            noWrap: true,
            shrink: true,
            color: ink(settings, "account"),
          }),
        ],
      ),
    );
  if (card.checked)
    heading.push(
      ui.text(card.checked, {
        size: 11.5,
        color: "text-weak",
      }),
    );
  if (card.current)
    heading.push(
      ui.row(
        {
          px: 7,
          py: 1,
          radius: 10,
          fill: "status-info-bg",
          help: en["limits.current"],
        },
        [
          ui.text("当前", {
            size: 11,
            weight: "medium",
            color: "text-interactive",
          }),
        ],
      ),
    );
  const nodes = [
    ui.row(
      {
        align: "center",
        wrap: true,
        gap: 6,
      },
      heading,
    ),
  ];
  if (card.error)
    nodes.push(
      ui.text(card.error, {
        ...body,
        wrap: true,
        color: ink(settings, "error"),
      }),
    );
  const sizes = grid(card.rows, inner, true);
  for (const [index, row] of card.rows.entries()) {
    if (index)
      nodes.push(
        ui.box({
          w: "full",
          h: 1,
          fill: "border-weak",
        }),
      );
    const when =
      row.resetsAtMs !== void 0 && row.reset
        ? en["limits.resetsIn"].replace("{{time}}", row.reset) +
          " · " +
          i18n.Date(row.resetsAtMs, "monthDayTime")
        : void 0;
    nodes.push(quotaRow(settings, row, sizes, when));
  }
  return ui.col(
    {
      ...raised,
      w: width,
      pt: 12,
      pb: 8,
      gap: 12,
      shrink: true,
      minW: 0,
    },
    nodes,
  );
}
function limits(screen, width, i18n, provider) {
  const { snapshot, settings } = screen;
  const content = [];
  if (screen.message)
    content.push(
      ui.text(screen.message, {
        color: screen.state === "error" ? ink(settings, "error") : "text-weak",
      }),
    );
  if (snapshot) {
    const display = displayOf(snapshot, screen.preferences.draft()?.saved() ? settings : void 0);
    const totals = sessionStrip(snapshot, display.words);
    if (totals)
      content.push(
        ui.row(
          {
            ...raised,
            w: "full",
            py: 8,
            gap: 16,
            wrap: true,
          },
          [
            ui.text(en[totals.tree ? "limits.sessionTree" : "limits.session"], {
              ...body,
              color: "text-weak",
            }),
            ...["input", "cached", "output"].map((key) =>
              ui.text(en[`limits.${key}`] + " " + totals[key], {
                ...body,
                weight: "medium",
              }),
            ),
          ],
        ),
      );
    const cards = limitCards(snapshot, display, Date.now(), provider);
    if (!cards.length) content.push(ui.text(en["limits.none"], { color: "text-weak" }));
    const room = width - 32;
    const columns = room >= 772 && cards.length > 1 ? 2 : 1;
    const cardWidth = Math.floor((room - (columns - 1) * 12) / columns);
    for (let index = 0; index < cards.length; index += columns)
      content.push(
        ui.row(
          {
            w: "full",
            gap: 12,
            align: "start",
          },
          cards
            .slice(index, index + columns)
            .map((card) => cardView(card, settings, cardWidth, i18n)),
        ),
      );
    if (cards.length) content.push(legend(display, settings));
  }
  return content;
}
// src/rune/usage.ts
var colors = ["#5489ed", "#36b89a", "#eea640", "#ad81eb", "#eb728a", "#8196aa"];
var series = (index) => ui.hex(colors[index]);
var muted = {
  ...body,
  color: "text-weak",
};
var heading = (text) =>
  ui.text(text, {
    weight: "semibold",
    size: 14,
  });
var amount = (mode) => (mode === "cost" ? formatUsd : formatTokens);
var card = {
  w: "full",
  borderWidth: 1,
  border: "border-weak",
  radius: 12,
  fill: "surface-1",
  pad: 12,
  gap: 10,
};
function figures(items) {
  return ui.row(
    {
      ...card,
      wrap: true,
      gap: 16,
    },
    items.map(([label, text]) =>
      ui.col(
        {
          grow: 1,
          gap: 3,
        },
        [
          ui.text(label, muted),
          ui.text(text, {
            size: 16,
            weight: "semibold",
            tabular: true,
          }),
        ],
      ),
    ),
  );
}
function shares(width, parts) {
  return ui.col(
    {
      w: "full",
      gap: 7,
    },
    [
      ui.row(
        {
          w: width,
          h: 8,
          radius: 4,
          clip: true,
          fill: "surface-2",
        },
        parts
          .filter((p) => p.share > 0)
          .map((part) =>
            ui.box({
              fill: series(part.color),
              h: 8,
              w: width * part.share,
              help: part.label,
            }),
          ),
      ),
      ui.row(
        {
          wrap: true,
          gap: 12,
        },
        parts.map((part) =>
          ui.row(
            {
              gap: 5,
              align: "center",
              shrink: true,
              minW: 0,
            },
            [
              ui.box({
                w: 9,
                h: 9,
                radius: 3,
                fill: series(part.color),
              }),
              ui.text(part.label, {
                ...body,
                wrap: true,
                shrink: true,
                minW: 0,
              }),
            ],
          ),
        ),
      ),
    ],
  );
}
function byType(data, mode, width) {
  return ui.col({ gap: 8 }, [
    heading(t(mode === "cost" ? "usage.costByType" : "usage.tokensByType")),
    shares(
      width,
      typeShares(data).map(({ type, value, share }, color) => ({
        color,
        share,
        label:
          t("usage.type." + type) +
          (type === "output" ? "(含推理)" : "") +
          " " +
          amount(mode)(value),
      })),
    ),
  ]);
}
var months = "1月 2月 3月 4月 5月 6月 7月 8月 9月 10月 11月 12月".split(" ");
function dateLabel(date) {
  return months[Number(date.slice(5, 7)) - 1] + " " + Number(date.slice(8));
}
function dailyCost(value) {
  if (value <= 0 || value >= 1) return formatUsd(value);
  const rounded = value.toFixed(4);
  if (rounded === "0.0000") return "<$0.0001";
  return "$" + rounded.replace(/(\.\d{2,}?)0+$/u, "$1");
}
function daily(chart, { day, mode, width, selectDay }) {
  const { dates, series: lines } = chart;
  const title = heading(t(mode === "cost" ? "usage.dailyCost" : "usage.dailyTokens"));
  if (dates.length < 2)
    return ui.col({ gap: 6 }, [title, ui.text(t("usage.chartNeedsDays"), muted)]);
  const top = niceMax(chartMax(chart));
  const height = 132;
  const plot = Math.max(50, width - 78);
  const step = Math.max(7, plot / dates.length);
  const contentWidth = step * dates.length;
  const exact = mode === "cost" ? dailyCost : formatCount;
  const ticks = [
    .../* @__PURE__ */ new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1]),
  ];
  function description(index) {
    const values = lines.map((line) => line.values[index] ?? 0);
    return [
      dates[index],
      ...lines.map((line, i) => line.name + " " + exact(values[i])),
      t("usage.total") + " " + exact(values.reduce((sum, value) => sum + value, 0)),
    ].join(" · ");
  }
  const bars = dates.map((date, index) => {
    const help = description(index);
    const slices = [];
    for (const line of lines) {
      const value = line.values[index] ?? 0;
      if (value > 0)
        slices.push(
          ui.box({
            w: "full",
            h: (value * height) / top,
            fill: series(line.color),
          }),
        );
    }
    return ui.col(
      {
        key: "day." + date,
        label: help,
        help,
        w: step - 2,
        h: height,
        justify: "end",
        fill: day === date ? "surface-2" : void 0,
        onPress: () => selectDay(date),
      },
      slices.reverse(),
    );
  });
  const selected = day ? dates.indexOf(day) : -1;
  return ui.col(
    {
      gap: 6,
      w: "full",
    },
    [
      title,
      ui.row(
        {
          gap: 6,
          w: "full",
          align: "start",
        },
        [
          ui.col(
            {
              w: 68,
              h: height,
              justify: "between",
            },
            [top, top / 2, 0].map((value) =>
              ui.text(amount(mode)(value), {
                ...muted,
                textAlign: "end",
                size: 11,
                truncate: true,
              }),
            ),
          ),
          ui.col(
            {
              key: "plot",
              w: plot,
              h: 156,
              scrollX: true,
              shrink: true,
              minW: 0,
            },
            [
              ui.col(
                {
                  key: "plot.inner",
                  w: contentWidth,
                  gap: 4,
                },
                [
                  ui.row(
                    {
                      gap: 2,
                      w: contentWidth,
                      h: height,
                    },
                    bars,
                  ),
                  ui.row(
                    {
                      w: contentWidth,
                      justify: "between",
                    },
                    ticks.map((i) => ui.text(dateLabel(dates[i]), muted)),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
      ...(selected >= 0
        ? [
            ui.text(description(selected), {
              ...body,
              wrap: true,
            }),
          ]
        : []),
    ],
  );
}
function breakdown(props, by) {
  const { report, provider, mode, width, show } = props;
  const rows = breakdownRows(report, mode, by, provider).slice(0, 40);
  return ui.col(
    {
      gap: 10,
      w: "full",
    },
    [
      ui.row(
        {
          align: "center",
          gap: 6,
          wrap: true,
        },
        [
          heading(t("usage.breakdown")),
          ...["model", "provider", "day"].map((value) =>
            ui.pill({
              key: "by." + value,
              text: t("usage.by." + value),
              pressed: by === value,
              onPress: () =>
                show({
                  state: "summary",
                  by: value,
                }),
            }),
          ),
        ],
      ),
      ...rows.map((row) => {
        const value = mode === "cost" && !row.priced ? "—" : amount(mode)(row.value);
        const other =
          mode === "cost" ? formatTokens(row.tokens) : row.priced ? formatUsd(row.costUsd) : "—";
        const cache = row.cache
          ? " · " + t("usage.column.cache") + " " + row.cache.text + (row.cache.low ? " ⚠" : "")
          : "";
        return ui.col(
          {
            key: "breakdown." + row.key,
            label: row.name,
            w: "full",
            gap: 5,
            onPress:
              by === "model"
                ? () =>
                    show({
                      state: "model",
                      key: row.key,
                    })
                : void 0,
          },
          [
            ui.row(
              {
                w: "full",
                gap: 8,
                wrap: true,
                justify: "between",
              },
              [
                ui.text(row.name, {
                  ...body,
                  weight: "medium",
                  truncate: true,
                  shrink: true,
                  minW: 0,
                  help: row.name,
                }),
                ui.text(value + " · " + formatShare(row.share), {
                  ...body,
                  textAlign: "end",
                  weight: "semibold",
                }),
              ],
            ),
            ui.row(
              {
                w: "full",
                h: 5,
                fill: "surface-2",
                radius: 3,
                clip: true,
              },
              row.share > 0
                ? [
                    ui.box({
                      w: width * row.share,
                      h: 5,
                      fill: series(row.color ?? 0),
                    }),
                  ]
                : [],
            ),
            ui.text(other + (mode === "cost" ? " Token" : "") + cache, {
              ...muted,
              w: "full",
              textAlign: "end",
              color: row.cache?.low ? "status-warning" : "text-weak",
            }),
          ],
        );
      }),
    ],
  );
}
function usage(props) {
  const { report, mode, detail, provider, width, show } = props;
  const view = usageView(report, mode, provider);
  if (!view.tokens.processed && !view.requests) return [ui.text(t("usage.empty"), muted)];
  const selected =
    detail.state === "model" ? modelDetail(report, mode, detail.key, provider) : void 0;
  if (selected) {
    const { model, cache, perMillionUsd } = selected;
    return [
      ui.row(
        {
          align: "center",
          gap: 8,
          wrap: true,
        },
        [
          ui.button({
            text: "返回",
            size: "small",
            variant: "ghost",
            onPress: () =>
              show({
                state: "summary",
                by: "model",
              }),
          }),
          heading(selected.name),
          ui.text(selected.providerName + " · " + formatShare(selected.share), muted),
        ],
      ),
      figures([
        [t("model.cost"), model.priced ? formatUsd(model.costUsd) : t("usage.noPrice")],
        [t("model.tokens"), formatTokens(model.tokens)],
        [t("model.perMillion"), perMillionUsd === void 0 ? "—" : formatUsd(perMillionUsd)],
        [t("model.cacheHit"), (cache?.text ?? "—") + (cache?.low ? " ⚠" : "")],
      ]),
      daily(selected.chart, props),
      byType(model.tokensByType, "tokens", width),
      byType(model.costByType, "cost", width),
    ];
  }
  const cost = mode === "cost";
  const { tokens } = view;
  const stats = [
    [t("usage.requests"), formatCount(view.requests)],
    [t("usage.processedTokens"), formatTokens(tokens.processed)],
    [t("usage.cachedInput"), formatTokens(tokens.cachedInput)],
    [t("usage.uncachedInput"), formatTokens(tokens.uncachedInput)],
    [t("usage.output"), formatTokens(tokens.output)],
  ];
  if (view.cacheSavingsUsd !== void 0)
    stats.push([t("usage.cacheSavings"), formatUsd(view.cacheSavingsUsd)]);
  return [
    ui.col(card, [
      ui.row(
        {
          gap: 12,
          align: "center",
          wrap: true,
        },
        [
          ui.text(amount(mode)(view.total), {
            size: 26,
            tabular: true,
            weight: "semibold",
          }),
          ui.text(t(cost ? "usage.apiEstimate" : "usage.processed"), muted),
          ui.text(
            t(view.sessions === 1 ? "usage.sessions.one" : "usage.sessions.other", {
              count: view.sessions,
            }),
            muted,
          ),
        ],
      ),
      shares(
        width - 26,
        view.providers.map((p) => ({
          color: p.color,
          share: p.share,
          label:
            p.name +
            " " +
            (cost ? formatUsd(p.costUsd) : formatTokens(p.tokens)) +
            " · " +
            formatShare(p.share),
        })),
      ),
    ]),
    ...(view.unpricedShare > 0
      ? [
          ui.text(t("usage.unpriced", { share: formatShare(view.unpricedShare) }), {
            ...body,
            wrap: true,
            color: "status-warning",
          }),
        ]
      : []),
    daily(view.chart, props),
    figures(stats),
    byType(view.byType, mode, width),
    breakdown(props, detail.state === "summary" ? detail.by : "model"),
  ];
}
// src/rune/dialog.ts
var tabs = ["limits", "cost", "tokens"];
function visible(request) {
  if (request.state === "ready") return request.answer;
  if (request.state === "loading") return request.previous;
}
function question(choice) {
  if (choice.scope !== "all") return t("scope." + choice.scope);
  return choice.range === "between" ? choice.from + " – " + choice.to : t("range." + choice.range);
}
function createDialog(quota, scope, editors, active, invalidate) {
  let dialog = { state: "limits" };
  let asked = 0;
  let day;
  let provider;
  let limitProvider;
  const choice = {
    scope: "all",
    sessionID: scope.sessionID,
    range: "7d",
    from: "",
    to: "",
  };
  function update() {
    if (active()) invalidate();
  }
  function ask(tab, reset = true) {
    if (!active()) return;
    const id = ++asked;
    if (tab === "limits") {
      dialog = { state: "limits" };
      update();
      return;
    }
    const previous = dialog.state === "usage" ? visible(dialog.request) : void 0;
    const detail =
      !reset && dialog.state === "usage"
        ? dialog.detail
        : {
            state: "summary",
            by: "model",
          };
    if (reset) day = void 0;
    const query = usageQuery(choice);
    const next = {
      state: "usage",
      mode: tab,
      detail,
      request: { state: "idle" },
    };
    dialog = next;
    if (!query) {
      next.request = { state: "invalid" };
      update();
      return;
    }
    const label = question(choice);
    next.request = {
      state: "loading",
      previous,
    };
    update();
    quota.usage(query, scope.directory).then(
      (report) => {
        if (id !== asked || !active()) return;
        next.request = {
          state: "ready",
          answer: {
            report,
            label,
          },
        };
        update();
      },
      (error) => {
        if (id !== asked || !active()) return;
        next.request = {
          state: "error",
          message: t("usage.error", { message: rpcErrorMessage(error) }),
        };
        update();
      },
    );
  }
  function filters(mode, invalid) {
    function change(patch) {
      if (dialog.state !== "usage" || !active()) return;
      Object.assign(choice, patch);
      ask(mode);
    }
    const nodes = [
      ui.row(
        {
          gap: 5,
          wrap: true,
          label: t("scope.label"),
        },
        ["all", "session", "tree"].map((scope) =>
          ui.pill({
            key: "scope." + scope,
            text: t("scope." + scope),
            pressed: choice.scope === scope,
            onPress: () => change({ scope }),
          }),
        ),
      ),
    ];
    if (choice.scope === "all") {
      nodes.push(
        ui.row(
          {
            gap: 5,
            wrap: true,
          },
          WINDOW_RANGES.map((range) =>
            ui.pill({
              key: "range." + range,
              text: t("range." + range),
              pressed: choice.range === range,
              onPress: () => change({ range }),
            }),
          ),
        ),
      );
      if (choice.range === "between")
        nodes.push(
          ui.row(
            {
              gap: 6,
              wrap: true,
              align: "center",
            },
            ["from", "to"].flatMap((key) => [
              ui.text(t("range." + key), body),
              editors.field(
                "range." + key,
                t("range." + key),
                choice[key],
                (text) => {
                  if (choice[key] !== text && choice.scope === "all" && choice.range === "between")
                    change({ [key]: text });
                },
                invalid,
                "YYYY-MM-DD",
              ),
            ]),
          ),
        );
    } else nodes.push(ui.text(t("range.wholeSession"), body));
    return nodes;
  }
  function providers(options, pick, set) {
    return ui.row(
      {
        gap: 5,
        wrap: true,
        label: t("provider.filter"),
      },
      [
        ui.pill({
          key: "providers.all",
          text: t("provider.all"),
          pressed: pick === void 0,
          onPress: () => set(),
        }),
        ...options.map(([key, name]) =>
          ui.pill({
            text: name,
            key: "filter." + key,
            pressed: pick === key,
            onPress: () => set(key),
          }),
        ),
      ],
    );
  }
  function content(screen, width, i18n) {
    const current = dialog;
    if (current.state === "limits") {
      const list = screen.snapshot ? limitProviders(screen.snapshot) : [];
      const pick = list.some(([id]) => id === limitProvider) ? limitProvider : void 0;
      const nodes = limits(screen, width, i18n, pick);
      if (list.length > 1)
        nodes.splice(
          screen.snapshot?.sessionTokens ? 1 : 0,
          0,
          providers(list, pick, (value) => {
            limitProvider = value;
            update();
          }),
        );
      return nodes;
    }
    const { request, mode, detail } = current;
    const nodes = filters(mode, request.state === "invalid");
    if (request.state === "invalid" || request.state === "error") {
      const error =
        request.state === "error"
          ? request.message
          : t(choice.scope === "all" ? "range.badDates" : "scope.needsSession");
      nodes.push(
        ui.text(error, {
          ...body,
          color: "status-danger-strong",
          wrap: true,
        }),
      );
    }
    const answer = visible(request);
    if (request.state === "loading")
      nodes.push(
        ui.text(t("usage.loading") + (answer ? " · " + answer.label : ""), {
          ...body,
          color: "text-weak",
        }),
      );
    if (answer) {
      const show = (detail) => {
        current.detail = detail;
        day = void 0;
        update();
      };
      const list = usageProviders(answer.report);
      const picked = list.some(([id]) => id === provider) ? provider : void 0;
      if (list.length)
        nodes.push(
          providers(list, picked, (value) => {
            provider = value;
            show({
              state: "summary",
              by: "model",
            });
          }),
        );
      nodes.push(
        ...usage({
          report: answer.report,
          mode,
          provider: picked,
          width: width - 44,
          day,
          detail,
          show,
          selectDay(date) {
            day = date;
            update();
          },
        }),
      );
    }
    return nodes;
  }
  const tab = () => (dialog.state === "limits" ? "limits" : dialog.mode);
  return {
    tab,
    ask,
    version: () => editors.version(),
    render(screen, width, i18n, settings) {
      const value = tab();
      const loading = dialog.state === "usage" && dialog.request.state === "loading";
      const header = ui.row(
        {
          w: "full",
          gap: 8,
          wrap: true,
          align: "center",
        },
        [
          ui.text(t("view." + value), {
            size: 18,
            weight: "semibold",
            grow: 1,
            color: ink(screen.settings, "title"),
          }),
          ui.row(
            {
              key: "views",
              gap: 4,
              wrap: true,
            },
            tabs.map((id) =>
              ui.pill({
                key: "view." + id,
                text: t("view." + id),
                pressed: value === id,
                onPress: () => {
                  if (value !== id) ask(id);
                },
              }),
            ),
          ),
          ui.button({
            text: "刷新",
            size: "small",
            variant: "neutral",
            loading: screen.activity === "refreshing" || loading,
            onPress: () => {
              screen.refresh();
              if (value !== "limits") ask(value, false);
            },
          }),
          ui.button({
            text: "设置",
            size: "small",
            variant: "ghost",
            onPress: settings,
          }),
        ],
      );
      return ui.col(
        {
          w: "full",
          h: "full",
          gap: 12,
          pad: 16,
        },
        [
          header,
          ui.col(
            {
              w: "full",
              grow: 1,
              shrink: true,
              minH: 0,
              scrollY: true,
              gap: 12,
            },
            content(screen, width, i18n),
          ),
        ],
      );
    },
  };
}
// src/rune/rpc-transport.ts
/** Desktop names its own server "local"; older windows also call it "sidecar". */
function targetServer(server) {
  return server == null || server === "local" || server === "sidecar" ? "local" : server;
}
function snapshotFor(value, scope) {
  return (
    isRecord(value) &&
    typeof value.serverId === "string" &&
    Number.isFinite(value.revision) &&
    Array.isArray(value.providers) &&
    Array.isArray(value.resetNotices) &&
    (value.sessionID === void 0 || value.sessionID === scope.sessionID)
  );
}
/** OnEvent allocates a host signal. Reuse each prefix across route and connection changes. */
function localEvents(server) {
  const signals = /* @__PURE__ */ new Map();
  return (type, scope, receive) => {
    if (!scope.directory) return () => {};
    const target = targetServer(scope.server);
    const key = target + ":" + type;
    let signal = signals.get(key);
    if (!signal) {
      signal = server.OnEvent(type, { server: target });
      signals.set(key, signal);
    }
    const connection = signal.Connect((event) => {
      if (event.serverId !== target || event.type !== type || !isRecord(event.data)) return;
      const payload = event.data;
      const turn = type.startsWith("session.");
      const data =
        turn && payload.sessionID == null && isRecord(payload.data) ? payload.data : payload;
      if (event.directory !== void 0 && event.directory !== scope.directory) return;
      for (const location of [payload.eventLocation, data.eventLocation])
        if (location !== void 0 && (!isRecord(location) || location.directory !== scope.directory))
          return;
      if (turn) {
        if (!scope.sessionID || data.sessionID !== scope.sessionID) return;
      } else if (event.directory === void 0 && data.eventLocation === void 0) return;
      receive(data);
    });
    return () => connection.Disconnect();
  };
}
function localClient(server, listen, scope) {
  async function call(method, input, options) {
    const response = await server.RpcAsync(QUOTA_RPC_ID, method, input, {
      server: targetServer(scope.server),
      timeout: 60,
      ...(scope.directory ? { directory: scope.directory } : {}),
    });
    if (options.signal.aborted) throw new Error("配额请求超时");
    const body = response.json;
    if (!response.ok) {
      if (isRecord(body) && typeof body.type === "string") throw body;
      throw new Error(response.error || `配额请求失败(${response.status})`);
    }
    if (!isRecord(body) || !("output" in body)) throw new Error("缺少配额响应");
    const output = body.output;
    if (
      (method === "snapshot" || method === "refresh") &&
      (!isRecord(output) || !snapshotFor(output.snapshot, scope))
    )
      throw new Error("配额快照无效");
    return output;
  }
  const rpc = {
    snapshot: (input, options) => call("snapshot", input, options),
    refresh: (input, options) => call("refresh", input, options),
    notices: (input, options) => call("notices", input, options),
    noticeList: (input, options) => call("noticeList", input, options),
    status: (input, options) => call("status", input, options),
    usage: (input, options) => call("usage", input, options),
    downloadPrices: (input, options) => call("downloadPrices", input, options),
    settings: (input, options) => call("settings", input, options),
    saveSettings: (input, options) => call("saveSettings", input, options),
    settingsSchema: (input, options) => call("settingsSchema", input, options),
    events: {
      on(name, handler, options) {
        const stop = listen(`rpc.${QUOTA_RPC_ID}.${name}`, scope, (data) => {
          if (scope.directory && snapshotFor(data.snapshot, scope))
            handler({
              location: { directory: scope.directory },
              data: { snapshot: data.snapshot },
            });
        });
        options?.signal?.addEventListener("abort", stop, { once: true });
        return stop;
      },
    },
  };
  return { rpc: () => rpc };
}
// src/client/settings-draft.ts
/**
 * A settings window's draft over the server's settings.jsonc, apart from any schema module: the
 * TUI's Settings tabs and the GUI's Settings page both edit through it, and both save with the
 * quota RPC's `saveSettings`, which writes only the changed keys and keeps the file's comments.
 * The rules a draft needs (each key's default, which keys hold records) come in as a
 * `SettingsShape`, which `settingsShape` makes from the schema's rules: the TUI's from
 * `settings/schema.ts`, the GUI's from the RPC's `settingsSchema`.
 */
function settingsShape(rules) {
  const entries = Object.entries(rules).filter(
    ([key, rule]) => key !== "version" && rule.fileOnly !== true,
  );
  return {
    defaults: Object.fromEntries(
      entries
        .filter(([, rule]) => rule.default !== void 0)
        .map(([key, rule]) => [key, copyDefault(rule.default)]),
    ),
    recordKeys: new Set(
      entries.filter(([, rule]) => RECORD_KINDS.includes(rule.kind)).map(([key]) => key),
    ),
  };
}
/** The ids switched off; every other provider is checked when found. */
var PROVIDERS_KEY = "providers.off";
function isTicked(off, id) {
  return !off.includes(id);
}
function withTick(off, id, on) {
  return on ? off.filter((other) => other !== id) : [.../* @__PURE__ */ new Set([...off, id])];
}
/** Changes by dotted key as the JSON merge patch `saveSettings` takes. */
function settingsPatch(changes) {
  const patch = {};
  for (const [key, value] of Object.entries(changes)) {
    const parts = key.split(".");
    let group = patch;
    for (const part of parts.slice(0, -1)) {
      group[part] ??= {};
      group = group[part];
    }
    group[parts[parts.length - 1]] = value;
  }
  return patch;
}
var same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** One entry of `record` set to `value`, or removed when `value` is the saved one. */
function changed(record, key, value, saved) {
  const next = { ...record };
  if (same(value, saved)) delete next[key];
  else next[key] = value;
  return next;
}
/** The saved server settings, and this window's changes and custom provider switches on top. */
function createSettingsDraft(createSignal, rpc, initialShape) {
  /** The rules' shape; a GUI page gives a new one when the server's schema changes. */
  const [shape, setShape] = createSignal(initialShape);
  const isRecordSetting = (key) => shape().recordKeys.has(key);
  let token = 0;
  const [baseline, setBaseline] = createSignal({ revision: ++token });
  const saved = () => baseline().settings;
  const setSaved = (settings) =>
    setBaseline({
      revision: ++token,
      settings,
    });
  const [changes, setChanges] = createSignal({});
  const [switches, setSwitches] = createSignal({});
  /** Custom providers the server would not switch on: their definition changed since shown. */
  const [changedIds, setChangedIds] = createSignal([]);
  const defaults = () => shape().defaults;
  /** The definition shown when each custom switch was changed, kept across live updates. */
  const reviewedFingerprints = /* @__PURE__ */ new Map();
  const [activity, setActivity] = createSignal({ state: "idle" });
  function pendingEdits() {
    const current = activity();
    return current.state === "saving" ? current.edits : void 0;
  }
  /** Keys reset since the last Save: a change back to the default keeps their removal. */
  const resets = /* @__PURE__ */ new Set();
  const savedValue = (key) => saved()?.values[key] ?? defaults()[key];
  /** Without `fromFile` (an older server), a value other than the default counts as set. */
  const savedInFile = (key) => {
    const current = saved();
    if (current === void 0) return false;
    if (!Array.isArray(current.fromFile)) return !same(savedValue(key), defaults()[key]);
    return current.fromFile.includes(key);
  };
  /** The saved value a draft is compared with: null for an unset key whose unset isn't its default. */
  const savedBase = (key) =>
    UNSET_IS_NOT_DEFAULT.has(key) && !savedInFile(key) ? null : savedValue(key);
  const savedCustom = (id) => saved()?.custom.find((entry) => entry.id === id);
  const patchedValue = (key, patch) => {
    if (isRecordSetting(key) && isRecord(patch)) {
      const next = { ...savedValue(key) };
      for (const [id, item] of Object.entries(patch))
        if (item === null) delete next[id];
        else next[id] = item;
      return next;
    }
    return patch === null ? defaults()[key] : patch;
  };
  const value = (key) =>
    Object.hasOwn(changes(), key) ? patchedValue(key, changes()[key]) : savedValue(key);
  const draftValue = (key, next) => {
    if (!isRecordSetting(key) || !isRecord(next)) return next === void 0 ? null : next;
    const before = savedValue(key);
    return Object.fromEntries(
      [.../* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(next)])]
        .filter((id) => !same(before[id], next[id]))
        .map((id) => [id, next[id] ?? null]),
    );
  };
  const customOn = (id) => switches()[id] ?? savedCustom(id)?.enabled ?? false;
  const count = () => Object.keys(changes()).length + Object.keys(switches()).length;
  const dirty = () => count() > 0 || activity().state === "saving";
  function trackRead(read) {
    const current = activity();
    if (current.state === "saving")
      setActivity({
        ...current,
        read,
      });
    else
      setActivity(
        read
          ? {
              state: "loading",
              read,
            }
          : { state: "idle" },
      );
  }
  async function readSaved() {
    const read = ++token;
    trackRead(read);
    try {
      const next = await rpc.settings();
      const current = activity();
      if (current.state !== "idle" && current.read === read) setSaved(next);
    } finally {
      const current = activity();
      if (current.state !== "idle" && current.read === read) trackRead();
    }
  }
  /** A successful write is authoritative even if no follow-up read reaches the draft. */
  async function refreshCommitted(sent, enabled = {}) {
    const { revision } = baseline();
    await readSaved().catch(() => void 0);
    if (baseline().revision !== revision) return;
    const current = saved() ?? {
      values: defaults(),
      fromFile: [],
      providers: [],
      custom: [],
    };
    const values = { ...current.values };
    const fromFile = new Set(current.fromFile ?? Object.keys(values).filter(savedInFile));
    for (const [key, patch] of Object.entries(sent)) {
      values[key] = patchedValue(key, patch);
      if (patch === null) fromFile.delete(key);
      else fromFile.add(key);
    }
    const custom = current.custom.map((entry) =>
      Object.hasOwn(enabled, entry.id)
        ? {
            ...entry,
            enabled: enabled[entry.id],
          }
        : entry,
    );
    setBaseline({
      revision,
      settings: {
        ...current,
        values,
        fromFile: [...fromFile],
        custom,
      },
    });
  }
  async function saveDraft(edits) {
    const sentChanges = changes();
    const sentSwitches = switches();
    const customEnabled = Object.fromEntries(
      Object.entries(sentSwitches).map(([id, enabled]) => [
        id,
        {
          enabled,
          fingerprint: reviewedFingerprints.get(id) ?? savedCustom(id)?.fingerprint ?? "",
        },
      ]),
    );
    const result = await rpc.saveSettings({
      patch: settingsPatch(sentChanges),
      ...(Object.keys(customEnabled).length > 0 ? { customEnabled } : {}),
    });
    const changedSince = result.issues
      .filter((issue) => issue.message === CHANGED_SINCE_REVIEW)
      .map((issue) => issue.key.slice(17));
    if (changedSince.length > 0) {
      await readSaved();
      setChangedIds(changedSince);
      for (const id of changedSince) reviewedFingerprints.delete(id);
      setSwitches((current) =>
        Object.fromEntries(Object.entries(current).filter(([id]) => !changedSince.includes(id))),
      );
    }
    if (!result.ok)
      throw new Error(result.issues.map((issue) => `${issue.key}: ${issue.message}`).join("; "));
    await refreshCommitted(sentChanges, sentSwitches);
    const remaining = {};
    for (const [key, patch] of edits.values)
      if (isRecordSetting(key) && isRecord(patch) && edits.resets.has(key)) {
        const draft = draftValue(key, patch);
        if (Object.keys(draft).length > 0) remaining[key] = draft;
      } else if (isRecordSetting(key) && isRecord(patch)) {
        const before = savedValue(key);
        const entries = Object.entries(patch).filter(
          ([id, item]) => !same(item === null ? void 0 : item, before[id]),
        );
        if (entries.length > 0) remaining[key] = Object.fromEntries(entries);
      } else if (patch === null ? savedInFile(key) : !same(patch, savedBase(key)))
        remaining[key] = patch;
    setChanges(remaining);
    resets.clear();
    for (const key of edits.resets) resets.add(key);
    setSwitches(
      Object.fromEntries(
        [...edits.switches].filter(([id, on]) => on !== (savedCustom(id)?.enabled ?? false)),
      ),
    );
  }
  /**
   * Puts one setting back to its default: Save removes it from settings.jsonc, so it follows the
   * default from then on, also a later one. A key the file does not set needs no change.
   */
  function reset(key) {
    resets.add(key);
    const edits = pendingEdits();
    edits?.resets.add(key);
    edits?.values.set(key, null);
    setChanges((current) => {
      const result = { ...current };
      if (savedInFile(key)) result[key] = null;
      else delete result[key];
      return result;
    });
  }
  return {
    /** Undefined until the first server answer. */
    saved,
    /**
     * Settings a snapshot carries; the same ones as the saved settings change nothing, and a read
     * that waits (Save's too) still counts.
     */
    receive(next) {
      if (same(next, saved())) return;
      trackRead();
      setSaved(next);
    },
    /** The rules' new shape (defaults, record keys); the draft's changes stay. */
    reshape(next) {
      setShape(next);
    },
    value,
    /**
     * Whether settings.jsonc leaves a key whose unset isn't its default (the request timeout)
     * unset, with this window's draft on top.
     */
    unset(key) {
      if (!UNSET_IS_NOT_DEFAULT.has(key)) return false;
      return Object.hasOwn(changes(), key) ? changes()[key] === null : !savedInFile(key);
    },
    set(key, next) {
      if (resets.has(key) && same(next, defaults()[key]) && !UNSET_IS_NOT_DEFAULT.has(key)) {
        reset(key);
        return;
      }
      const pending = pendingEdits();
      if (pending) {
        if (isRecordSetting(key) && isRecord(next) && pending.resets.has(key))
          pending.values.set(key, next);
        else if (isRecordSetting(key) && isRecord(next)) {
          const before = value(key);
          const edits = Object.fromEntries(
            [.../* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(next)])]
              .filter((id) => !same(before[id], next[id]))
              .map((id) => [id, next[id] ?? null]),
          );
          pending.values.set(key, {
            ...pending.values.get(key),
            ...edits,
          });
        } else pending.values.set(key, next === void 0 ? null : next);
      }
      const patch = draftValue(key, next);
      const unchanged =
        same(UNSET_IS_NOT_DEFAULT.has(key) ? (next ?? null) : next, savedBase(key)) ||
        (isRecordSetting(key) && isRecord(patch) && Object.keys(patch).length === 0);
      setChanges((current) => {
        const result = { ...current };
        if (unchanged) delete result[key];
        else result[key] = patch;
        return result;
      });
    },
    reset,
    customOn,
    switchCustom(id, on) {
      reviewedFingerprints.set(id, savedCustom(id)?.fingerprint ?? "");
      pendingEdits()?.switches.set(id, on);
      setChangedIds((current) => current.filter((other) => other !== id));
      setSwitches((current) => changed(current, id, on, savedCustom(id)?.enabled));
    },
    changedSinceReview: (id) => changedIds().includes(id),
    /**
     * Every custom provider switch back to its saved state: the flips not saved yet are dropped,
     * also one made while Save waits. settings.jsonc is not touched.
     */
    discardSwitches() {
      for (const id of Object.keys(switches())) reviewedFingerprints.delete(id);
      pendingEdits()?.switches.clear();
      setSwitches({});
    },
    dirty,
    /** How many settings and custom provider switches the draft changes. */
    count,
    changedKeys: () => Object.keys(changes()),
    async load() {
      await readSaved();
    },
    /**
     * Saves one setting straight away, apart from the window's draft (the Plugin tab's
     * switches), then reads the saved settings again. The error says why the server refused it.
     */
    async saveNow(key, next) {
      const result = await rpc.saveSettings({ patch: settingsPatch({ [key]: next }) });
      if (!result.ok)
        throw new Error(result.issues.map((issue) => `${issue.key}: ${issue.message}`).join("; "));
      await refreshCommitted({ [key]: next });
    },
    /**
     * Sends the changes and switches in one save; nothing is saved when the server refuses any
     * of them, and the error says why. A switch-on carries the fingerprint of the definition
     * shown: one that changed since is reloaded and marked, not switched on. A change made while
     * it saves (one back to the old value too) stays unsaved.
     */
    save() {
      const current = activity();
      if (current.state === "saving") return current.done;
      if (!dirty()) return Promise.resolve();
      const edits = {
        values: /* @__PURE__ */ new Map(),
        switches: /* @__PURE__ */ new Map(),
        resets: /* @__PURE__ */ new Set(),
      };
      const done = saveDraft(edits).finally(() => {
        const latest = activity();
        if (latest.state !== "saving") return;
        setActivity(
          latest.read
            ? {
                state: "loading",
                read: latest.read,
              }
            : { state: "idle" },
        );
      });
      setActivity({
        state: "saving",
        edits,
        done,
      });
      return done;
    },
    discard() {
      reviewedFingerprints.clear();
      resets.clear();
      const edits = pendingEdits();
      edits?.resets.clear();
      edits?.values.clear();
      edits?.switches.clear();
      setChanges({});
      setSwitches({});
      setChangedIds([]);
    },
  };
}
// src/view/settings-edit.ts
/**
 * Small edits of the display settings that the TUI's Settings tabs and the GUI's Settings page
 * share: a value put at a path, a step through a list, a row's own name. Pure.
 */
/** Puts `value` at `keys` in `target` itself; undefined removes the key. */
function putAt(target, keys, value) {
  let parent = target;
  for (const key of keys.slice(0, -1)) {
    if (!isRecord(parent[key])) parent[key] = {};
    parent = parent[key];
  }
  const last = keys[keys.length - 1];
  if (value === void 0) delete parent[last];
  else parent[last] = value;
}
/**
 * A copy of the settings with `value` at `keys` (a key may hold a dot, like a row id);
 * undefined removes the key, which puts a color back to the theme's or a row name back.
 */
function setIn(settings, keys, value) {
  const next = JSON.parse(JSON.stringify(settings));
  putAt(next, keys, value);
  return next;
}
/** The value `delta` steps from `current` in `values`, wrapping; an unknown one counts as the first. */
function stepIn(values, current, delta) {
  return values[(Math.max(0, values.indexOf(current)) + delta + values.length) % values.length];
}
/**
 * Your name for a row; nothing typed puts its own name back. A name equal to its own label
 * stays, so it shows where `words.rowNames` "short" would show the window's short name.
 */
function renameRow(settings, surface, rowId, text) {
  const label = text.trim();
  return setIn(settings, [surface, "names", rowId], label || void 0);
}
// src/view/presets.ts
/** Every color role, in the order the Colors lines list them. */
var COLOR_ROLES = [
  "good",
  "warning",
  "low",
  "empty",
  "title",
  "provider",
  "account",
  "label",
  "percent",
  "reset",
  "value",
  "error",
  "statusName",
  "separator",
  "arrows",
];
function layoutChoice(barWidth, indent, labelWidth, providerGap) {
  return {
    "layout.barWidth": barWidth,
    "layout.indent": indent,
    "layout.labelWidth": labelWidth,
    "layout.providerGap": providerGap,
  };
}
function toastChoice(afterReply, afterQuestion, afterCompaction, resetNotice) {
  return {
    "toast.afterReply": afterReply,
    "toast.afterQuestion": afterQuestion,
    "toast.afterCompaction": afterCompaction,
    "toast.whenAllFail": true,
    "toast.resetNotice": resetNotice,
  };
}
/** Every color line: `changes`' colors, the theme's for the rest. */
function colorChoice(changes) {
  return Object.fromEntries(COLOR_ROLES.map((role) => [`colors.${role}`, changes[role]]));
}
/** Each preset's choices by name, with the values each sets by path. */
var PRESET_CHOICES = {
  layout: {
    compact: layoutChoice(6, 1, 6, 0),
    normal: layoutChoice("fill", 1, 8, 1),
    large: layoutChoice("fill", 2, 8, 2),
  },
  toast: {
    "only failures": toastChoice("off", false, false, "off"),
    quiet: toastChoice("off", false, true, "off"),
    normal: toastChoice("low", false, true, "off"),
    "every reply": toastChoice("always", true, true, "all"),
  },
  colors: {
    "theme colors": colorChoice({}),
    grey: colorChoice({
      good: "muted",
      warning: "muted",
      provider: "muted",
      label: "muted",
      arrows: "muted",
    }),
  },
  words: {
    normal: {
      "words.percent": "left",
      "words.reset": "smart",
      "words.rowNames": "short",
    },
    short: {
      "words.percent": "bare",
      "words.reset": "compact",
      "words.rowNames": "short",
    },
    "spelled out": {
      "words.percent": "remaining",
      "words.reset": "exact",
      "words.rowNames": "full",
    },
  },
};
/** The preset choice whose values all match the lines' values; undefined is "your own". */
function presetChoice(name, value) {
  return Object.entries(PRESET_CHOICES[name]).find(([, values]) =>
    Object.entries(values).every(([path, wanted]) => value(path) === wanted),
  )?.[0];
}
// src/gui/settings-model.ts
/** The provider settings the Providers section nests under each provider's switch. */
var PROVIDER_KEYS = {
  cursor: [
    "providers.cursor.plan",
    "providers.cursor.includedApiUsd",
    "providers.cursor.billingCycleStartDay",
  ],
  opencode: ["providers.opencode.monthlyLimitUsd"],
  openai: ["providers.openai.codexCliSource", "providers.openai.resetCredits"],
};
var colorKeys = (roles) => roles.map((role) => `colors.${role}`);
/** Every section, in page order. */
var SECTIONS = [
  {
    id: "places",
    keys: ["sidebar.show", "collapsed.show", "statusLine.show", "toast.show"],
  },
  {
    id: "sidebar",
    keys: ["sidebar.sessionTokens", "sidebar.showPlan", "sidebar.runsOut"],
    editor: "sidebar",
  },
  {
    id: "collapsed",
    keys: ["collapsed.runsOut"],
    editor: "collapsed",
  },
  {
    id: "statusLine",
    keys: [
      "statusLine.strip",
      "statusLine.withSidePanel",
      "statusLine.composerPill",
      "statusLine.home",
      "statusLine.detail",
      "statusLine.showPlan",
      "statusLine.runsOut",
      "statusLine.width",
      "statusLine.autoScrollSeconds",
    ],
    editor: "statusLine",
  },
  {
    id: "toast",
    preset: "toast",
    keys: [
      "toast.afterReply",
      "toast.afterQuestion",
      "toast.afterCompaction",
      "toast.whenAllFail",
      "toast.resetNotice",
      "toast.layout",
      "toast.seconds",
      "toast.sessionTokens",
      "toast.runsOut",
    ],
    editor: "toast",
  },
  {
    id: "colors",
    preset: "colors",
    keys: [
      ...colorKeys(["good", "warning", "low", "empty"]),
      "colors.levelBy",
      "colors.warningBelow",
      "colors.lowBelow",
      ...colorKeys(["title", "provider", "account", "label", "percent", "reset", "value"]),
      ...colorKeys(["error", "statusName", "separator", "arrows"]),
    ],
  },
  {
    id: "layout",
    preset: "layout",
    keys: [
      "layout.bar",
      "layout.barWidth",
      "layout.evenUse",
      "layout.indent",
      "layout.labelWidth",
      "layout.providerGap",
      "layout.separator",
    ],
  },
  {
    id: "words",
    preset: "words",
    keys: [
      "words.percent",
      "words.reset",
      "words.resetDecimals",
      "words.rowNames",
      "words.detail",
      "words.onlyCurrentModel",
      "words.customProviderPrefix",
      "words.sessionTokens",
    ],
  },
  {
    id: "providers",
    keys: [PROVIDERS_KEY, ...Object.values(PROVIDER_KEYS).flat()],
  },
  {
    id: "checking",
    keys: [
      "providers.checking.minIntervalMs",
      "providers.checking.requestTimeoutMs",
      "providers.checking.waitForQuotaReset",
      "providers.pricing.source",
      "providers.pricing.autoRefreshDays",
      "providers.pricing.refreshConnectedProviders",
    ],
  },
  {
    id: "plugin",
    keys: ["system.oldCommands", "system.exportFile", "system.telemetry"],
    instant: true,
  },
  {
    id: "file",
    keys: [],
  },
  {
    id: "opencode",
    keys: [],
  },
];
/** Rune uses the strip width and bar cap but lays out its own name column. */
var TUI_ONLY = /* @__PURE__ */ new Set(["layout.indent", "layout.labelWidth"]);
/** The colors of the bar levels themselves, which can't follow the bar color. */
var LEVEL_COLORS = /* @__PURE__ */ new Set(["colors.good", "colors.warning", "colors.low"]);
var MINUTE_MS = 6e4;
/**
 * Numbers picked from a few values instead of typed: milliseconds read badly. A value the file
 * sets outside the list is offered too.
 */
var SUGGESTED = {
  "providers.checking.minIntervalMs": [1, 2, 5, 10, 15, 30].map((count) => count * MINUTE_MS),
  "providers.checking.requestTimeoutMs": [null, 5e3, 8e3, 12e3, 2e4, 3e4],
};
function optionWords(key, value) {
  return { key: `option.${key}.${String(value)}` };
}
function suggestedWords(key, value) {
  if (value === null) return { key: `option.${key}.unset` };
  if (key === "providers.checking.minIntervalMs")
    return {
      key: "option.minutes",
      params: { count: value / MINUTE_MS },
    };
  return {
    key: "option.seconds",
    params: { count: value / 1e3 },
  };
}
/** The control `key` gets from its rule, with `current` among a suggested list's choices. */
function controlFor(key, rule, current) {
  switch (rule.kind) {
    case "boolean":
      return { kind: "switch" };
    case "choice":
      return {
        kind: "select",
        options: rule.values.map((value) => ({
          value,
          words: optionWords(key, value),
        })),
      };
    case "number": {
      const suggested = Object.hasOwn(SUGGESTED, key) ? SUGGESTED[key] : void 0;
      if (suggested)
        return {
          kind: "select",
          options: (typeof current === "number" && !suggested.includes(current)
            ? [...suggested, current]
            : suggested
          ).map((value) => ({
            value,
            words: suggestedWords(key, value),
          })),
        };
      return {
        kind: "number",
        integer: rule.integer,
        ...(rule.min !== void 0 ? { min: rule.min } : {}),
        ...(rule.above !== void 0 ? { above: rule.above } : {}),
        ...(rule.max !== void 0 ? { max: rule.max } : {}),
        nullable: rule.nullable === true,
        ...(rule.word !== void 0 ? { word: rule.word } : {}),
      };
    }
    case "color":
      return {
        kind: "color",
        options: [
          {
            value: void 0,
            words: { key: "option.color.theme" },
          },
          ...THEME_COLOR_NAMES.filter((name) => name !== "bar" || !LEVEL_COLORS.has(key)).map(
            (name) => ({
              value: name,
              words: { key: `option.color.${name}` },
            }),
          ),
        ],
      };
    case "separator":
      return {
        kind: "text",
        maxLength: rule.maxLength,
      };
    default:
      return { kind: "none" };
  }
}
/** The value a typed number stands for: null for nothing typed when allowed, else undefined. */
function typedNumber(control, text) {
  const trimmed = text.trim().replace(/^\$/u, "");
  if (!trimmed) return control.nullable ? null : void 0;
  const value = Number(trimmed);
  return Number.isFinite(value) &&
    (!control.integer || Number.isInteger(value)) &&
    (control.min === void 0 || value >= control.min) &&
    (control.above === void 0 || value > control.above) &&
    (control.max === void 0 || value <= control.max)
    ? value
    : void 0;
}
/** A number control's range in words, from the rule: "1–120", "above 0", "at least 1". */
function rangeWords(control) {
  if (control.min !== void 0 && control.max !== void 0)
    return {
      key: "settings.range.between",
      params: {
        min: control.min,
        max: control.max,
      },
    };
  if (control.above !== void 0)
    return {
      key: "settings.range.above",
      params: { min: control.above },
    };
  if (control.min !== void 0)
    return {
      key: "settings.range.atLeast",
      params: { min: control.min },
    };
}
/**
 * A section's rows: its keys the rules have, so a key an older server lacks is left out. The
 * Providers section lists only its nested provider settings here.
 */
function sectionRows(section, rules) {
  return section.keys
    .filter((key) => Object.hasOwn(rules, key) && key !== "providers.off")
    .map((key) => ({
      key,
      rule: rules[key],
    }));
}
/** The settings each surface's tree edits, from the rules: hidden, order, names, window. */
function editorKeys(surface, rules) {
  const tree = /* @__PURE__ */ new Set(["strings", "rowOrder", "names", "window"]);
  return Object.entries(rules)
    .filter(([key, rule]) => key.startsWith(`${surface}.`) && tree.has(rule.kind))
    .map(([key]) => key);
}
/**
 * The settings a section's Reset puts back to their defaults: its rows, and its tree's settings
 * but the row names, as the TUI's Reset does.
 */
function resetKeys(section, rules) {
  const own = section.keys.filter((key) => Object.hasOwn(rules, key));
  const tree = section.editor
    ? editorKeys(section.editor, rules).filter((key) => !key.endsWith(".names"))
    : [];
  return [...own, ...tree];
}
/** The settings only settings.jsonc sets, from the rules: the file-only ones and `version`. */
function fileOnlyKeys(rules) {
  return Object.entries(rules)
    .filter(([key, rule]) => rule.fileOnly === true || key === "version")
    .map(([key]) => key);
}
function presetNames(name) {
  return Object.keys(PRESET_CHOICES[name]);
}
/**
 * The surface settings `after` changes from `before`, among `keys`, as [key, new value]: what a
 * tree edit (show or hide, order, name, window) sets in the draft.
 */
function changedSettings(before, after, keys) {
  const at = (settings, key) => {
    let value = settings;
    for (const part of key.split("."))
      value = typeof value === "object" && value !== null ? value[part] : void 0;
    return value;
  };
  return keys
    .filter((key) => JSON.stringify(at(before, key)) !== JSON.stringify(at(after, key)))
    .map((key) => [key, at(after, key)]);
}
/** Search the same translated words and rule choices the page displays. IDs follow data-action. */
function desktopSettingsIndex(rules, saved, t) {
  const items = [];
  for (const group of SECTIONS) {
    const section = `section.${group.id}`;
    const alias = `${section}.tui`;
    const add = (item) => {
      items.push({
        ...item,
        group,
        section: t(section),
        keywords: [...(item.keywords ?? []), ...(Object.hasOwn(en, alias) ? [t(alias)] : [])],
      });
    };
    const setting = (key, rule, provider) => {
      const control = controlFor(key, rule);
      const keywords = [];
      if (control.kind === "select" || control.kind === "color")
        for (const { value, words } of control.options)
          keywords.push(Object.hasOwn(en, words.key) ? t(words.key, words.params) : String(value));
      if (control.kind === "color") keywords.push(t("settings.custom"));
      if (control.kind === "number" && control.word)
        keywords.push(control.word, t("settings.fixed"));
      if (TUI_ONLY.has(key)) keywords.push(t("settings.tuiOnly"));
      if (provider) keywords.push(provider.label, provider.id);
      const name = `setting.${key}`;
      const description = `${name}.description`;
      add({
        id: key,
        key,
        title: Object.hasOwn(en, name) ? t(name) : key,
        description: Object.hasOwn(en, description) ? t(description) : void 0,
        keywords,
        parent: provider && `provider.${provider.id}`,
      });
    };
    if (group.id === "providers") {
      for (const provider of saved.providers) {
        add({
          id: `provider.${provider.id}`,
          key: PROVIDERS_KEY,
          title: provider.label,
          keywords: [provider.id],
        });
        for (const key of PROVIDER_KEYS[provider.id] ?? [])
          if (rules[key]) setting(key, rules[key], provider);
      }
      for (const entry of saved.custom)
        add({
          id: `custom.${entry.id}`,
          key: "providers.custom",
          title: entry.label,
          keywords: [entry.id],
        });
    } else if (group.id === "file") for (const key of fileOnlyKeys(rules)) setting(key, rules[key]);
    else if (group.id === "opencode")
      for (const key of ["opencode.panel", "opencode.theme"])
        add({
          id: key,
          key,
          title: t(key),
          description: t(`${key}.description`),
        });
    else {
      if (group.preset) {
        const id = `preset.${group.preset}`;
        add({
          id,
          title: t(id),
          description: t("preset.description"),
          keywords: presetNames(group.preset).map((name) => t(`${id}.${name}`)),
        });
      }
      for (const row of sectionRows(group, rules)) setting(row.key, row.rule);
      if (group.editor) {
        const names = group.editor === "sidebar" || group.editor === "toast";
        add({
          id: `editor.${group.editor}`,
          title: t(names ? "editor.summaryNames" : "editor.summaryWindow"),
          keywords: editorKeys(group.editor, rules),
        });
      }
    }
  }
  return items;
}
// src/tui/window/studio-model.ts
var PREVIEWS = ["Live", "Warning", "Low", "Error"];
/** Include saved slots that are missing from the snapshot. Hidden slots also stay fixed on moves. */
function completeOrder(saved, live) {
  return [...saved, ...new Set(live.filter((id) => !saved.includes(id)))];
}
function providerSlots(settings, surface, snapshot) {
  return completeOrder(
    settings[surface].providerOrder,
    snapshot?.providers.map((p) => p.providerId) ?? [],
  );
}
/** Production folds consecutive dividers and drops trailing ones. Associate the last divider in
 * each break with the visible provider following it, even across hidden or offline providers. */
function breaksBefore(slots, visible) {
  const breaks = /* @__PURE__ */ new Map();
  let pending;
  slots.forEach((id, index) => {
    if (id === "---") pending = index;
    else if (visible.has(id) && pending !== void 0) {
      breaks.set(id, pending);
      pending = void 0;
    }
  });
  return breaks;
}
/** Account groups can repeat a row or omit earlier windows. Moves use the saved
 * provider-wide order, followed by any unlisted rows in snapshot order. */
function rowSlots(settings, surface, placement, owner) {
  const live = placement.rows.get(owner) ?? [];
  const all =
    placement.snapshot?.providers.find((p) => p.providerId === owner)?.rows.map((row) => row.id) ??
    live;
  const slots = completeOrder(settings[surface].rowOrder[owner] ?? [], all);
  return {
    live,
    slots,
    visible: slots.filter((key) => live.includes(key)),
  };
}
function placeItem(settings, surface, placement, source, destination) {
  if (source.kind === "row") {
    const { owner, id } = source;
    const { live, slots, visible } = rowSlots(settings, surface, placement, owner);
    const from = visible.indexOf(id);
    const to =
      typeof destination === "number"
        ? from + destination
        : destination.kind === "row" && destination.owner === owner
          ? visible.indexOf(destination.id)
          : -1;
    if (from < 0 || to < 0 || to >= visible.length || from === to) return settings;
    visible.splice(from, 1);
    visible.splice(to, 0, id);
    let index = 0;
    const next = slots.map((key) => (live.includes(key) ? visible[index++] : key));
    return setIn(settings, [surface, "rowOrder", owner], next);
  }
  const slots = providerSlots(settings, surface, placement.snapshot);
  const visible = new Set(placement.providers);
  const breaks = breaksBefore(slots, visible);
  const slotOf = (item) =>
    item.kind === "divider" ? item.slot : slots.indexOf(item.kind === "row" ? item.owner : item.id);
  const indices = slots.flatMap((id, index) => (visible.has(id) ? [index] : []));
  const path = [surface, "providerOrder"];
  if (source.kind === "insert" || source.kind === "divider") {
    if (surface !== "sidebar") return settings;
    const from = source.kind === "divider" ? source.slot : -1;
    if (from >= 0 && slots[from] !== "---") return settings;
    const free = slots.flatMap((id, index) => (visible.has(id) && !breaks.has(id) ? [index] : []));
    const current = indices.find((index) => index > from) ?? from;
    const to =
      typeof destination !== "number"
        ? slotOf(destination)
        : destination < 0
          ? free.filter((i) => i < current).at(-1)
          : free.find((i) => i > (from < 0 ? -1 : current));
    if (to === void 0 || !free.includes(to)) return settings;
    if (from >= 0) slots.splice(from, 1);
    slots.splice(from >= 0 && from < to ? to - 1 : to, 0, "---");
    return setIn(settings, path, slots);
  }
  const from = indices.indexOf(slotOf(source));
  const to =
    typeof destination === "number"
      ? from + destination
      : destination.kind === "divider"
        ? indices.findIndex((index) => index > destination.slot)
        : indices.indexOf(slotOf(destination));
  if (from < 0 || to < 0 || to >= indices.length || from === to) return settings;
  const moving = indices.map((i) => slots[i]);
  moving.splice(from, 1);
  moving.splice(to, 0, source.id);
  indices.forEach((slot, i) => {
    slots[slot] = moving[i];
  });
  return setIn(settings, path, slots);
}
function hideItem(surface, item) {
  return (settings) => {
    if (item.kind === "divider") {
      const order = settings.sidebar.providerOrder;
      if (surface !== "sidebar" || order[item.slot] !== "---") return settings;
      return setIn(
        settings,
        ["sidebar", "providerOrder"],
        order.filter((_, i) => i !== item.slot),
      );
    }
    const hidden = settings[surface].hidden;
    return hidden.includes(item.id)
      ? settings
      : setIn(settings, [surface, "hidden"], [...hidden, item.id]);
  };
}
function inspector(part, surface) {
  switch (part) {
    case "title":
      return ["words.percent", "colors.title"];
    case "bar":
    case "empty":
      return [
        "layout.bar",
        "layout.barWidth",
        "layout.evenUse",
        "colors.levelBy",
        "colors.warningBelow",
        "colors.lowBelow",
        "colors.good",
        "colors.warning",
        "colors.low",
        "colors.empty",
      ];
    case "label":
      return ["words.rowNames", "layout.labelWidth", "layout.indent", "colors.label"];
    case "percent":
      return ["words.percent", "colors.percent"];
    case "reset":
      return ["words.reset", "words.resetDecimals", "colors.reset"];
    case "gap":
      return ["layout.providerGap"];
    case "separator":
      return surface === "statusLine"
        ? ["layout.separator", "colors.separator"]
        : ["colors.separator"];
    case "session":
      return [`${surface}.sessionTokens`, "words.sessionTokens", "colors.label", "colors.value"];
    case "runsOut":
      return [`${surface}.runsOut`, "colors.warning"];
    default:
      return [`colors.${part}`];
  }
}
// src/tui/window/studio-canvas.ts
function previewSnapshot(snapshot, preview, colors) {
  if (preview === "Live") return snapshot;
  const percent =
    preview === "Warning"
      ? Math.floor((colors.lowBelow + colors.warningBelow) / 2)
      : Math.floor(colors.lowBelow / 2);
  return {
    ...snapshot,
    providers: snapshot.providers.map((provider) => {
      if (preview === "Error")
        return {
          ...provider,
          error: { code: "timeout" },
        };
      return {
        ...provider,
        rows: provider.rows.map((row) =>
          row.percentRemaining === void 0
            ? row
            : {
                ...row,
                percentRemaining: percent,
              },
        ),
      };
    }),
  };
}
// src/tui/window/surface-editor.ts
/** Sidebar and Toast list each provider's rows under it; Collapsed and Status line don't. */
function showsRows(page) {
  return page === "sidebar" || page === "toast";
}
/** The windows ‹ › steps through: lowest, then the group's own; none for fewer than two. */
function windowChoices(group) {
  const windows = group.rows.flatMap(({ row }) =>
    row.window && row.percentRemaining !== void 0 ? [row.window] : [],
  );
  const unique = [...new Set(windows)];
  return unique.length > 1 ? ["lowest", ...unique] : [];
}
/** A provider's rows that `hidden` leaves on the page, as one group: its window and summary. */
function shownGroup(provider, hidden) {
  const rows = provider.rows.filter((row) => !hidden.includes(row.id));
  return {
    providerId: provider.providerId,
    rows: rows.map((row) => visibleRow(row, {})),
  };
}
/**
 * The tree and edits of `surface`'s page. Without a snapshot the tree is empty, so only the
 * surface switch and the ticks edit anything. Each edit reads the settings it is given.
 */
function surfaceEditor(surface, snapshot) {
  const withRows = showsRows(surface);
  const namesKey = surface === "toast" ? "toast" : "sidebar";
  const windowsKey = surface === "statusLine" ? "statusLine" : "collapsed";
  const seats = new Set(
    snapshot?.providers.flatMap((provider) =>
      provider.rows
        .filter((row) => row.id.startsWith("alibaba-token-plan.team."))
        .map((row) => row.id),
    ),
  );
  function summary(row, words = DEFAULT_WORDS, nowMs = 0) {
    const item = visibleRow(row, {});
    const { name, value, reset } = rowFacts(
      item,
      { rows: [item] },
      {
        words,
        nowMs,
        names: "label",
        percent: "words",
      },
    );
    return {
      original:
        ((seats.size > 1 && seats.has(row.id)) || row.providerId.startsWith("ext-")) && row.account
          ? `${name} (${row.account})`
          : name,
      detail: `${value}${afterPercent(reset, " · ")}`,
    };
  }
  function tree(settings) {
    const { providerOrder, rowOrder } = settings[surface];
    return ordered(snapshot?.providers ?? [], (item) => item.providerId, providerOrder).map(
      (provider) => {
        return {
          provider,
          rows: ordered(
            provider.rows.filter(
              (row, index) => provider.rows.findIndex((other) => other.id === row.id) === index,
            ),
            (row) => row.id,
            rowOrder[provider.providerId] ?? [],
          ),
        };
      },
    );
  }
  /**
   * The settings with `id` (a provider, or a row within its provider) moved to the index `to`
   * picks in its list of `providers`, the settings' tree; the same object when it stays.
   */
  function placed(settings, providers, id, to) {
    const providerIds = providers.map(({ provider }) => provider.providerId);
    const from = providerIds.indexOf(id);
    if (from >= 0) {
      const index = to(providerIds, from);
      if (index === from) return settings;
      return setIn(
        settings,
        [surface, "providerOrder"],
        moveTo(providerIds, id, index, settings[surface].providerOrder),
      );
    }
    const owner = providers.find((item) => item.rows.some((row) => row.id === id));
    if (!owner) return settings;
    const rowIds = owner.rows.map((row) => row.id);
    const rowFrom = rowIds.indexOf(id);
    const index = to(rowIds, rowFrom, owner);
    if (index === rowFrom) return settings;
    return setIn(
      settings,
      [surface, "rowOrder", owner.provider.providerId],
      moveTo(rowIds, id, index, settings[surface].rowOrder[owner.provider.providerId]),
    );
  }
  /** The provider's window set to the choice `next` picks from its choices and current window. */
  function windowEdit(providerId, next) {
    return (settings) => {
      const provider = snapshot?.providers.find((item) => item.providerId === providerId);
      const group = provider && shownGroup(provider, settings[surface].hidden);
      const choices = group ? windowChoices(group) : [];
      if (withRows || !group || choices.length === 0) return settings;
      const windows = settings[windowsKey].window;
      const { [providerId]: _ownPick, ...withoutOwnPick } = windows;
      const inherited = windowFor(withoutOwnPick, group);
      const picked = next(choices, windowFor(windows, group));
      return setIn(
        settings,
        [windowsKey, "window", providerId],
        picked === inherited ? void 0 : picked,
      );
    };
  }
  return {
    /** The tree's lines, top to bottom: each provider, then its rows on a page that shows rows. */
    lines(settings, nowMs) {
      const shown = settings[surface];
      const names = settings[namesKey].names;
      const windows = settings[windowsKey].window;
      const words = settings.words;
      const off = (id) => !shown.show || shown.hidden.includes(id);
      return tree(settings).flatMap(({ provider, rows }) => {
        const { providerId } = provider;
        const group = shownGroup(provider, shown.hidden);
        const named = {
          error: provider.error,
          name: provider.label,
        };
        const error = provider.rows.length === 0 ? errorWords(named, nowMs) : void 0;
        const picked = withRows ? void 0 : pickRow(group, windowFor(windows, group));
        const providerLine = {
          id: providerId,
          providerId,
          row: false,
          last: false,
          label: provider.label,
          detail: error ?? (picked ? summary(picked.row, words, nowMs).detail : ""),
          ...(!withRows && windowChoices(group).length > 0
            ? { window: windowFor(windows, group) }
            : {}),
          hidden: shown.hidden.includes(providerId),
          muted: off(providerId),
        };
        if (!withRows) return [providerLine];
        return [
          providerLine,
          ...rows.map((row) => {
            const { original, detail } = summary(row, words, nowMs);
            const renamed = names[row.id];
            return {
              id: row.id,
              providerId,
              row: true,
              last: row === rows.at(-1),
              label: renamed ?? original,
              detail:
                renamed !== void 0
                  ? `原名「${original}」`
                  : row.prominence === "supplementary" && words.detail !== "detailed"
                    ? "仅在显示全部行时"
                    : detail,
              hidden: shown.hidden.includes(row.id),
              muted: off(row.id) || shown.hidden.includes(providerId),
            };
          }),
        ];
      });
    },
    /** The surface switch on top of the page, flipped. */
    toggleSurface() {
      return (settings) => setIn(settings, [surface, "show"], !settings[surface].show);
    },
    /** A tick: the page shows the provider or row again, or leaves it out. */
    toggleHidden(id) {
      return (settings) => {
        const { hidden } = settings[surface];
        const next = hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
        return setIn(settings, [surface, "hidden"], next);
      };
    },
    /**
     * ‹ or ›: the provider's window steps `delta` through its choices. The window it would show
     * without a pick of its own is no pick, so it follows "For all providers" again. Nothing on a
     * line without ‹ ›: a page that shows rows, or a provider with fewer than two windows.
     */
    cycleWindow(providerId, delta) {
      return windowEdit(providerId, (choices, current) => stepIn(choices, current, delta));
    },
    /** A click on one of the provider's windows (`windowChoices`): the same as stepping to it. */
    pickWindow(providerId, choice) {
      return windowEdit(providerId, (choices, current) =>
        choices.includes(choice) ? choice : current,
      );
    },
    /** The windows a provider's ‹ › steps through; none where `cycleWindow` does nothing. */
    windowChoices(providerId, settings) {
      const provider = snapshot?.providers.find((item) => item.providerId === providerId);
      if (withRows || !provider) return [];
      return windowChoices(shownGroup(provider, settings[surface].hidden));
    },
    /** shift+↑↓: `id` moves `delta` places. */
    move(id, delta) {
      return (settings) =>
        placed(settings, tree(settings), id, (order, from) =>
          clamp(from + delta, 0, order.length - 1),
        );
    },
    /**
     * A drag: `id` goes where the pointer is, `pointer` lines below the tree's first line. A row
     * never leaves its provider: a pointer outside counts as its provider's first or last row.
     */
    drag(id, pointer) {
      return (settings) => {
        const providers = tree(settings);
        const height = (item) => 1 + (withRows ? item.rows.length : 0);
        return placed(settings, providers, id, (order, from, owner) => {
          if (!owner) return dropIndex(from, providers.map(height), pointer);
          const firstRowLine =
            1 +
            providers
              .slice(0, providers.indexOf(owner))
              .reduce((sum, item) => sum + height(item), 0);
          return dropIndex(
            from,
            order.map(() => 1),
            pointer - firstRowLine,
          );
        });
      };
    },
    /**
     * e or a double-click on a row: typing its new name (nothing typed puts its own name back),
     * with the hint. Its line's label is the input's placeholder. Undefined for a provider, or on a
     * page without rows.
     */
    rename(id) {
      const all = snapshot?.providers.flatMap((provider) => provider.rows) ?? [];
      const row = withRows ? all.find((item) => item.id === id) : void 0;
      if (!row) return void 0;
      return {
        hint: `输入新名称后按回车 · 不输入直接回车 = 恢复原名（「${summary(row).original}」）· esc 停止`,
        apply: (text) => (next) => renameRow(next, namesKey, id, text),
      };
    },
  };
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
/**
 * Where a dragged block goes, given the line under the pointer (0 = the first block's first
 * line). It moves only when the pointer would land inside it after the move, so blocks of
 * different heights never flip back and forth.
 */
function dropIndex(from, heights, pointer) {
  const starts = [];
  let total = 0;
  for (const height of heights) {
    starts.push(total);
    total += height;
  }
  const line = clamp(pointer, 0, total - 1);
  const over = starts.filter((start) => start <= line).length - 1;
  const fromHeight = heights[from] ?? 1;
  const overStart = starts[over] ?? 0;
  if (over > from) return line >= overStart + (heights[over] ?? 1) - fromHeight ? over : from;
  if (over < from) return line < overStart + fromHeight ? over : from;
  return from;
}
function moveTo(order, id, index, saved = []) {
  const next = order.filter((item) => item !== id);
  next.splice(index, 0, id);
  const visible = new Set(order);
  saved.forEach((item, slot) => {
    if (!visible.has(item)) next.splice(slot, 0, item);
  });
  return next;
}
// src/rune/studio-state.ts
function studioFor(surface = "sidebar", preview = "Live") {
  return {
    surface,
    selection: { state: "overview" },
    preview,
    overflow: "natural",
    start: 0,
  };
}
function reveal(current, key) {
  if (key === "studio") return studioFor();
  const section = SECTIONS.find(
    ({ id, keys }) =>
      key === "section." + id ||
      key === "editor." + id ||
      key === "preset." + id ||
      keys.includes(key),
  );
  if (!section || (!section.editor && !section.preset && section.id !== "places")) return current;
  if (
    section.id === "colors" &&
    !["colors.levelBy", "colors.warningBelow", "colors.lowBelow"].includes(key)
  )
    return {
      ...current,
      selection: { state: "colors" },
    };
  const next = studioFor(
    section.editor ??
      (key === "layout.separator" || key === "statusLine.show"
        ? "statusLine"
        : key === "collapsed.show"
          ? "collapsed"
          : key === "toast.show"
            ? "toast"
            : "sidebar"),
    current.preview,
  );
  for (const part of ["bar", "label", "reset", "percent", "session"])
    if (inspector(part, next.surface).includes(key) && !key.startsWith(next.surface + "."))
      next.selection = {
        state: "inspect",
        target: { part },
      };
  return next;
}
function dragGroup(item) {
  return item.kind === "row" ? "row:" + item.owner : "provider";
}
function dragData(item) {
  if (item.kind === "insert") return "insert";
  return item.kind === "divider" ? "divider:" + item.slot : item.kind + ":" + item.id;
}
function createStudio(screen, rules, target) {
  const state = screen.preferences;
  const studio = state.studio(target);
  const { surface, preview } = studio;
  const { settings } = screen;
  const snapshot = screen.snapshot && previewSnapshot(screen.snapshot, preview, settings.colors);
  const groups = snapshot ? visibleGroups(snapshot, settings, surface, settings.words) : [];
  const rows = /* @__PURE__ */ new Map();
  for (const group of groups) {
    const ids = rows.get(group.providerId) ?? [];
    for (const { row } of group.rows) if (!ids.includes(row.id)) ids.push(row.id);
    rows.set(group.providerId, ids);
  }
  const placement = {
    providers: [...rows.keys()],
    rows,
    snapshot,
  };
  const breaks = breaksBefore(
    providerSlots(settings, surface, snapshot),
    new Set(placement.providers),
  );
  const tree = surfaceEditor(surface, snapshot);
  const lines = tree.lines(settings, Date.now());
  const keys = editorKeys(surface, rules);
  function apply(edit) {
    state.edit(() => {
      const before = settingsFromValues(state.preview() ?? {});
      for (const [key, value] of changedSettings(before, edit(before), keys))
        state.draft().set(key, value);
    });
  }
  function navigate(change) {
    state.navigate({
      ...studio,
      ...change,
    });
  }
  function select(target, groupId) {
    navigate({
      selection: {
        state: "inspect",
        target,
        groupId,
      },
    });
  }
  function overview() {
    navigate({ selection: { state: "overview" } });
  }
  function hide(item) {
    apply(hideItem(surface, item));
    overview();
  }
  function move(source, destination) {
    apply((before) => placeItem(before, surface, placement, source, destination));
    if (
      source.kind === "divider" ||
      source.kind === "insert" ||
      (source.kind === "provider" &&
        studio.selection.state === "inspect" &&
        studio.selection.target.item?.kind === "divider")
    )
      overview();
  }
  const providers = placement.providers.map((id) => ({
    kind: "provider",
    id,
  }));
  const dividers = [...breaks.values()].map((slot) => ({
    kind: "divider",
    slot,
  }));
  const sources = [...providers, ...dividers];
  if (surface === "sidebar") sources.push({ kind: "insert" });
  for (const [owner, ids] of rows)
    for (const id of ids)
      sources.push({
        kind: "row",
        id,
        owner,
      });
  const hidden = [];
  for (const provider of snapshot?.providers ?? []) {
    const { providerId } = provider;
    const ids = settings[surface].hidden;
    if (ids.includes(providerId))
      hidden.push({
        kind: "provider",
        id: providerId,
      });
    for (const id of new Set(provider.rows.map((row) => row.id)))
      if (ids.includes(id))
        hidden.push({
          kind: "row",
          id,
          owner: providerId,
        });
  }
  function drop(event, onto) {
    const restore = hidden.find(
      (item) => dragGroup(item) === event.group && dragData(item) === event.data,
    );
    if (restore && restore.kind !== "divider" && onto && dragGroup(onto) === event.group) {
      apply(tree.toggleHidden(restore.id));
      return;
    }
    const source = sources.find(
      (item) => dragGroup(item) === event.group && dragData(item) === event.data,
    );
    if (!source) return;
    if (!onto) {
      if (source.kind !== "insert") hide(source);
      return;
    }
    if (dragGroup(onto) !== event.group) return;
    if (source.kind === "divider" || source.kind === "insert") {
      if (onto.kind !== "provider") return;
      const id =
        event.placement === "after"
          ? placement.providers[placement.providers.indexOf(onto.id) + 1]
          : onto.id;
      if (id)
        move(source, {
          kind: "provider",
          id,
        });
      return;
    }
    const order =
      source.kind === "row"
        ? rowSlots(settings, surface, placement, source.owner).visible
        : placement.providers;
    const from = order.indexOf(source.id);
    const to =
      onto.kind === "divider"
        ? order.findIndex((id) => breaks.get(id) === onto.slot)
        : order.indexOf(onto.id);
    if (to < 0 || from === to) return;
    const edge = onto.kind === "divider" ? "before" : event.placement;
    const adjustment = edge === "before" && from < to ? -1 : edge === "after" && from > to ? 1 : 0;
    move(source, to - from + adjustment);
  }
  return {
    screen,
    settings,
    snapshot,
    state,
    studio,
    surface,
    tree,
    lines,
    hidden,
    placement,
    breaks,
    apply,
    navigate,
    select,
    overview,
    hide,
    move,
    drop,
  };
}
// src/rune/settings-state.ts
function createSettingsPageState(data, refresh = () => {}, active = () => true, sessionID) {
  let page = { state: "idle" };
  let action = { state: "idle" };
  let draft;
  let offered;
  let request = 0;
  let studio = studioFor();
  let search;
  let preview = "active";
  const invalid = /* @__PURE__ */ new Map();
  const info = {
    status: { state: "loading" },
    notices: { state: "loading" },
  };
  const update = () => {
    if (active()) refresh();
  };
  function set(next) {
    action = next;
    update();
  }
  async function read(key, id) {
    let reading;
    try {
      reading = {
        state: "ready",
        text:
          key === "status"
            ? await data.status(sessionID)
            : (await data.notices())
                .map((n) => [n.message, n.url].filter(Boolean).join(" "))
                .join("\n") || t("plugin.noNotices"),
      };
    } catch (error) {
      reading = {
        state: "error",
        message: t("plugin.loadFailed", { message: rpcErrorMessage(error) }),
      };
    }
    if (active() && request === id) {
      info[key] = reading;
      update();
    }
  }
  async function load() {
    if (!active() || page.state === "loading" || action.state === "saving") return;
    const id = ++request;
    page = {
      state: "loading",
      id,
    };
    update();
    try {
      const schema = await data.settingsSchema();
      if (!active() || id !== request) return;
      const shape = settingsShape(schema.rules);
      if (draft) draft.reshape(shape);
      else draft = createSettingsDraft(createHostSignalFactory(update), data, shape);
      await draft.load();
      if (!active() || id !== request) return;
      page = {
        state: "ready",
        draft,
        schema,
      };
      for (const key of ["status", "notices"]) {
        info[key] = { state: "loading" };
        read(key, id);
      }
    } catch (error) {
      if (!active() || id !== request) return;
      page = {
        state: "error",
        message: isRpcUnavailable(error)
          ? t("settings.unavailable")
          : t("settings.error", { message: rpcErrorMessage(error) }),
      };
    }
    update();
  }
  async function save(key, value) {
    if (!active() || page.state !== "ready" || action.state === "saving") return;
    if (!key && (invalid.size || !page.draft.dirty())) return;
    set({
      state: "saving",
      key,
    });
    try {
      if (key) await page.draft.saveNow(key, value);
      else await page.draft.save();
      if (active())
        set({
          state: "success",
          message: t("settings.saved"),
        });
    } catch (error) {
      if (active())
        set({
          state: "error",
          message: t("settings.saveFailed", { message: rpcErrorMessage(error) }),
        });
    }
  }
  let prices = { state: "idle" };
  return {
    load,
    save,
    invalid,
    info,
    page: () => page,
    action: () => action,
    draft: () => draft,
    prices: () => prices,
    async download() {
      if (!active() || prices.state === "saving") return;
      prices = { state: "saving" };
      update();
      try {
        const result = await data.downloadPrices();
        if (active())
          prices = {
            state: result.ok ? "success" : "error",
            message: result.message,
          };
      } catch (error) {
        if (active())
          prices = {
            state: "error",
            message: rpcErrorMessage(error),
          };
      }
      update();
    },
    receive(next) {
      if (!active() || next === offered) return;
      offered = next;
      draft?.receive(next);
    },
    studio(target) {
      if (target && search !== target) studio = reveal(studio, target);
      search = target;
      return studio;
    },
    navigate(next) {
      if (!active()) return;
      studio = next;
      update();
    },
    previewMode: () => preview,
    setPreview(mode) {
      if (preview === mode || !active()) return;
      preview = mode;
      update();
    },
    preview() {
      if (preview === "suspended") return draft?.saved()?.values;
      if (!draft?.saved()) return;
      return {
        ...draft.saved()?.values,
        ...Object.fromEntries(draft.changedKeys().map((key) => [key, draft?.value(key)])),
      };
    },
    edit(change) {
      if (!active() || page.state !== "ready") return;
      if (action.state !== "saving") action = { state: "idle" };
      change();
      update();
    },
    discard() {
      if (!active() || action.state === "saving" || !draft) return;
      if (action.state !== "confirm") {
        set({ state: "confirm" });
        return;
      }
      invalid.clear();
      studio = studioFor(studio.surface);
      draft.discard();
      set({ state: "idle" });
    },
    cancel() {
      if (active() && action.state === "confirm") set({ state: "idle" });
    },
  };
}
// src/rune/settings-tree.ts
function windowControl(s, id = "*") {
  const { surface, settings, tree } = s;
  if (surface !== "collapsed" && surface !== "statusLine") return [];
  const all = id === "*";
  const line = s.lines.find((item) => item.id === id);
  const key = "editor." + surface + "." + (all ? "all" : id + ".window");
  const current = all ? (settings[surface].window["*"] ?? "lowest") : line?.window;
  if (!current) return [];
  const found = new Set(
    s.snapshot?.providers.flatMap((provider) =>
      provider.rows.flatMap((row) =>
        row.window && row.percentRemaining !== void 0 ? [row.window] : [],
      ),
    ),
  );
  const choices = all
    ? [
        "lowest",
        ...Object.keys(WINDOWS).filter((window) => found.has(window) || window === current),
      ]
    : tree.windowChoices(id, settings);
  const label = all ? "默认时间窗口" : "配额时间窗口";
  return [
    ui.settingsRow(
      {
        id: key,
        title: label,
      },
      ui.select({
        key,
        label,
        value: current,
        options: choices.map((value) => ({
          value,
          label: value === "lowest" ? t("settings.window.lowest") : WINDOWS[value].short,
        })),
        onChange: ({ value }) => {
          const choice = choices.find((item) => item === value);
          if (choice)
            s.apply(
              all
                ? (before) =>
                    setIn(before, [surface, "window", "*"], choice === "lowest" ? void 0 : choice)
                : tree.pickWindow(id, choice),
            );
        },
      }),
    ),
  ];
}
function moveButtons(s, item, label) {
  const horizontal = s.surface === "statusLine" && item.kind === "provider";
  const key =
    "editor." + s.surface + "." + (item.kind === "divider" ? "divider." + item.slot : item.id);
  return ui.row(
    {
      align: "center",
      gap: 4,
    },
    [
      ...[-1, 1].map((delta) =>
        ui.button({
          key: key + (delta < 0 ? ".up" : ".down"),
          size: "small",
          variant: "ghost",
          label:
            "移动 " +
            label +
            (horizontal ? (delta < 0 ? " 左" : " 右") : delta < 0 ? " 上" : " 下"),
          text: horizontal ? (delta < 0 ? "‹" : "›") : delta < 0 ? "↑" : "↓",
          onPress: () => s.move(item, delta),
        }),
      ),
      item.kind === "row"
        ? ui.switch({
            key,
            checked: true,
            label: "显示 " + label,
            onChange: ({ checked }) => {
              if (!checked) s.hide(item);
            },
          })
        : ui.button({
            key: key + ".hide",
            text: item.kind === "divider" ? "移除分隔线" : "隐藏",
            size: "small",
            variant: "ghost",
            onPress: () => s.hide(item),
          }),
    ],
  );
}
function selectedItem(s, item, editors) {
  const label =
    item.kind === "divider"
      ? "分隔线"
      : (s.lines.find((line) => line.id === item.id)?.label ?? item.id);
  const nodes = [
    ui.settingsRow(
      {
        id: "selected",
        title: label,
      },
      moveButtons(s, item, label),
    ),
  ];
  if (item.kind !== "provider") return nodes;
  nodes.push(...windowControl(s, item.id));
  const { surface, settings } = s;
  if (surface === "sidebar") return nodes;
  const rows = ordered(
    s.snapshot?.providers.find((p) => p.providerId === item.id)?.rows ?? [],
    (row) => row.id,
    settings[surface].rowOrder[item.id] ?? [],
  );
  const seen = /* @__PURE__ */ new Set();
  for (const row of rows) {
    if (seen.has(row.id) || !s.placement.rows.get(item.id)?.includes(row.id)) continue;
    seen.add(row.id);
    const key = "editor." + surface + "." + row.id;
    const title = row.account ? row.label + " (" + row.account + ")" : row.label;
    nodes.push(
      ui.settingsRow(
        {
          id: key,
          title,
        },
        moveButtons(
          s,
          {
            kind: "row",
            id: row.id,
            owner: item.id,
          },
          title,
        ),
      ),
    );
    const rename = s.tree.rename(row.id);
    if (surface === "toast" && rename)
      nodes.push(
        ui.settingsRow(
          {
            id: key + ".name",
            title: "自定义名称",
          },
          editors.field(
            key + ".name",
            "重命名 " + title,
            settings.toast.names[row.id] ?? "",
            (text) => s.apply(rename.apply(text)),
            false,
            title,
          ),
        ),
      );
  }
  return nodes;
}
// src/rune/panel.ts
function expanded(screen, width, edit) {
  const { snapshot, settings } = screen;
  const message = screen.message ? [ui.text(screen.message, { color: "text-weak" })] : [];
  if (!snapshot) return message;
  const panel = panelView(snapshot, settings, Date.now());
  const sizes = grid(
    panel.groups.flatMap((group) => group.rows),
    width,
  );
  function provider(group) {
    const field = (part, node) => (edit ? edit.heading(group, part, node) : node);
    const heading = [
      field(
        "provider",
        ui.text(group.name, {
          ...body,
          weight: "semibold",
          color: ink(settings, "provider"),
        }),
      ),
    ];
    if (group.account)
      heading.push(
        field(
          "account",
          ui.text(group.account, {
            ...body,
            color: ink(settings, "account"),
          }),
        ),
      );
    const state = group.error ?? (group.unchecked ? en["panel.notChecked"] : void 0);
    const extra = [];
    if (state)
      (group.error && points(group.error) > width / 2 ? extra : heading).push(
        field(
          group.error ? "error" : "value",
          ui.text(state, {
            ...body,
            wrap: true,
            color: ink(settings, group.error ? "error" : "value"),
          }),
        ),
      );
    const header = ui.col({ w: "full" }, [
      ui.row(
        {
          w: "full",
          align: "center",
          wrap: true,
          gap: 6,
          pb: 2,
        },
        heading,
      ),
      ...extra,
    ]);
    const block = ui.col({ w: "full" }, [
      edit ? edit.provider(group, header) : header,
      ...group.rows.map((row) =>
        edit
          ? edit.row(group, row.id, (decorate) => quotaRow(settings, row, sizes, void 0, decorate))
          : quotaRow(settings, row, sizes),
      ),
    ]);
    return edit ? edit.block(group, block) : block;
  }
  const items = sidebarItems(
    panel.groups,
    settings.sidebar.providerOrder,
    (group) => group.providerId,
  );
  const nodes = items.map((item, index) => {
    if (item.kind === "providers")
      return ui.col(
        {
          gap: 10 * settings.layout.providerGap,
          w: "full",
        },
        item.groups.map(provider),
      );
    const color = ink(settings, "separator");
    const line =
      ui.divider?.({
        w: "full",
        color,
      }) ??
      ui.box({
        w: "full",
        h: 1,
        fill: color,
      });
    const next = items[index + 1];
    return edit && next?.kind === "providers" && next.groups[0]
      ? edit.divider(next.groups[0], line)
      : line;
  });
  if (!nodes.length) nodes.push(ui.text(en["limits.none"], { color: "text-weak" }));
  if (items[0]?.kind === "divider") nodes.push(...message);
  else nodes.unshift(...message);
  if (panel.session) {
    const line = ui.row(
      {
        gap: 6,
        wrap: true,
      },
      [
        ui.text(en["panel.session"], {
          ...body,
          weight: "semibold",
          color: ink(settings, "label"),
        }),
        ui.text(panel.session, {
          ...body,
          color: ink(settings, "value"),
        }),
      ],
    );
    nodes.push(edit ? edit.session(line) : line);
  }
  if (panel.lowCache)
    nodes.push(
      ui.text(panel.lowCache, {
        ...body,
        color: ink(settings, "warning"),
      }),
    );
  return nodes;
}
var railLabels = {
  copilot: "GH",
  "github copilot": "GH",
  openai: "OAI",
  codex: "OAI",
  "openai/codex": "OAI",
  claude: "ANT",
  gemini: "Gem",
  anthropic: "ANT",
  "anthropic-api": "API",
  openrouter: "OR",
  cursor: "CUR",
  commandcode: "CMD",
  "alibaba-coding-plan": "Ali C",
  "alibaba-token-plan": "Ali T",
  "google-gemini-cli": "Gem",
  "google-agy": "AGY",
  "google-agy-acp": "ACP",
  "google-ai-plan": "GAI",
  "minimax-coding-plan": "MM",
  "minimax-china-coding-plan": "MM CN",
  "kimi-code-plan-global": "Kimi",
  "kimi-code-plan-cn": "K CN",
  deepseek: "DS",
  xiaomi: "MiMo",
  "opencode-go": "Go",
  opencode: "Zen",
  "ollama-cloud": "Oll",
  "quota-providers": "Ext",
};
function railNames(groups) {
  function fit(base, suffix = "") {
    let length = Math.max(0, 5 - suffix.length);
    while (length > 0 && points(sliceColumns(base, length) + suffix) > 44) length--;
    return sliceColumns(base, length) + suffix;
  }
  const names = groups.map(({ providerId, name }) => {
    const id = providerId.toLowerCase();
    const alias = [
      id,
      id.startsWith("ext-") ? id.slice(id.lastIndexOf("-") + 1) : id,
      name.trim().toLowerCase(),
    ].find((key) => Object.hasOwn(railLabels, key));
    return fit(alias ? railLabels[alias] : name);
  });
  const taken = new Set(names);
  return names.map((name) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    let number = 1;
    while (taken.has(fit(name, String(number)))) number++;
    const label = fit(name, String(number));
    taken.add(label);
    return label;
  });
}
function rail(screen, toggle, edit) {
  const { snapshot, settings } = screen;
  const groups =
    snapshot && (edit || settings.collapsed.show)
      ? pickedGroups(snapshot, settings, "collapsed", Date.now(), { percent: "number" })
      : [];
  const names = railNames(groups);
  return ui.col(
    {
      gap: 10,
      px: 4,
      py: 4,
      w: "full",
      align: "center",
      maxW: edit ? void 0 : 52,
      scrollY: !edit,
      h: edit ? void 0 : "full",
    },
    [
      ...(edit
        ? []
        : [
            ui.button({
              text: "›",
              label: "展开配额",
              size: "small",
              variant: "ghost",
              onPress: toggle,
            }),
          ]),
      ...groups.map((group, index) => {
        const { row, error } = group;
        const help = details(group);
        const bar = row && track(settings, row, 40);
        const entry = ui.col(
          {
            w: 44,
            align: "center",
            gap: 3,
            label: help,
            help,
            ...(edit
              ? {}
              : {
                  onPress: toggle,
                  hover: "surface-hover",
                  radius: 4,
                  cursor: "pointer",
                }),
          },
          [
            ui.text(names[index], {
              size: 11,
              noWrap: true,
              color: ink(settings, "provider"),
            }),
            ui.text(error ? "⚠" : (row?.value ?? "—"), {
              size: 11,
              tabular: true,
              noWrap: true,
              maxW: 44,
              truncate: row?.percent === void 0,
              color: ink(
                settings,
                error ? "error" : row?.percent === void 0 ? "value" : "percent",
                row,
              ),
            }),
            ...(bar ? [bar] : []),
          ],
        );
        return edit ? edit.provider(group, entry) : entry;
      }),
      ...(screen.message
        ? [
            ui.text("…", {
              size: 11,
              help: screen.message,
              label: screen.message,
            }),
          ]
        : []),
    ],
  );
}
function addPanel(desktop, side) {
  const { ctx, layout, current } = desktop;
  let localRail;
  const panel = ctx.AddPanel({
    id: "quota",
    title: en["panel.tab"],
    icon: "window-analytics",
    enabled: (sessionId) => current({ sessionId })?.settings.sidebar.show === true,
    onFocus: () => panel.Refresh(),
    render(view, props) {
      const screen = current(props);
      if (!screen?.sessionID || !screen.settings.sidebar.show) return null;
      const { settings, preferences, sessionID } = screen;
      if (props.compact || localRail !== preferences) localRail = void 0;
      const compact = props.compact || localRail === preferences;
      side.panel(sessionID, props, compact);
      const width = props.width && props.width > 0 ? Math.floor(props.width) : 320;
      return view.Memo(
        "quota-panel",
        screen.version + (compact ? ":rail:" : ":full:") + width,
        () => {
          const toggle = view.Handler(() => {
            if (current(props)?.preferences !== preferences) return;
            localRail = compact ? void 0 : preferences;
            side.toggle(sessionID, !compact);
            layout.SetPanelCompact("quota", !compact);
            panel.Refresh();
          });
          if (compact) return rail(screen, toggle);
          const title = sidebarTitle(settings.words).replace("▼", "▾");
          const collapse = {
            key: "collapse",
            label: "折叠配额",
            onPress: toggle,
          };
          const heading = ui.frame
            ? ui.frame(
                {
                  ...collapse,
                  role: "button",
                  focusable: true,
                  cursor: "pointer",
                  hover: "surface-hover",
                  radius: 4,
                  px: 6,
                  py: 3,
                  keys: ["Enter"],
                  onKey: toggle,
                },
                [
                  ui.text(title, {
                    ...body,
                    weight: "semibold",
                    color: ink(settings, "title"),
                  }),
                ],
              )
            : ui.button({
                ...collapse,
                text: title,
                size: "small",
                variant: "ghost",
              });
          const content = ui.col(
            {
              gap: 8,
              px: 12,
              py: 10,
              w: "full",
              shrink: false,
            },
            [
              ui.row(
                {
                  align: "center",
                  justify: "between",
                  w: "full",
                },
                [
                  heading,
                  ui.button({
                    text: en["view.limits"],
                    size: "small",
                    variant: "ghost",
                    onPress: view.Handler(() => screen.open()),
                  }),
                ],
              ),
              ...expanded(screen, width - 24),
            ],
          );
          return ui.col(
            {
              w: "full",
              h: "full",
              scrollY: true,
            },
            [content],
          );
        },
      );
    },
  });
  return panel;
}
// src/rune/strip.ts
var GAP = 6;
function item(settings, group, detail, one) {
  const { row, error, unchecked } = group;
  const fields = [
    {
      role: "statusName",
      text: group.title,
    },
  ];
  const reset = detail === "full" || detail === "reset";
  if (row?.percent === void 0) {
    const text =
      retainedStatusBalance(row, error) ??
      error ??
      (unchecked ? en["panel.notChecked"] : row?.value);
    if (text)
      fields.push({
        role: error ? "error" : "value",
        text,
      });
  } else {
    if (one)
      fields.push({
        role: "label",
        text: row.name,
      });
    if ((detail === "full" || detail === "bar") && settings.layout.bar !== "none")
      fields.push({
        role: "bar",
        width: trackWidth(settings, one ? 80 : 40),
      });
    fields.push({
      role: "percent",
      text: row.value,
    });
    if (error)
      fields.push({
        role: "error",
        text: reset ? error : "⚠",
      });
    else if (reset && row.reset)
      fields.push({
        role: "reset",
        text: row.reset,
        joined: joinsPercent(row.reset),
      });
    if (row.pace)
      fields.push({
        role: "warning",
        text: "(" + row.pace.words + ")",
      });
  }
  return {
    fields,
    width: fields.reduce(
      (total, field) =>
        total +
        GAP +
        (field.role === "bar" ? field.width : points(field.text) - (field.joined ? GAP : 0)),
      -6,
    ),
  };
}
function strip(screen, view, width, edit) {
  const { snapshot, settings } = screen;
  if (!snapshot) {
    if (screen.state !== "error") return null;
    return ui.row(
      {
        w: "full",
        h: 26,
        px: 12,
        gap: GAP,
        justify: "end",
        align: "center",
        clip: true,
      },
      [
        ui.text(screen.message, {
          ...body,
          noWrap: true,
          minW: 0,
          shrink: true,
          truncate: true,
          color: ink(settings, "error"),
        }),
      ],
    );
  }
  const { detail, width: limit } = settings.statusLine;
  const one = detail === "one";
  const all = pickedGroups(
    snapshot,
    settings,
    "statusLine",
    Date.now(),
    one ? { percent: "words" } : {},
  );
  const groups = one ? all.slice(0, 1) : all;
  if (!groups.length) return null;
  const room = Math.max(1, Math.min(width - 24, limit ? limit * 8 : width));
  const separator = settings.layout.separator;
  const previous = 18;
  const overflow = edit?.overflow;
  const next = points("+" + groups.length + " ›") + GAP;
  const widths = (level) => groups.map((group) => item(settings, group, level, one).width);
  const page = stripLayout({
    widths: {
      full: widths("full"),
      bar: widths("bar"),
      reset: widths("reset"),
      numbers: widths("numbers"),
    },
    room: overflow ? Math.max(1, room - previous - next) : room,
    separator: separator ? points(separator) + 12 : GAP,
    previous,
    next,
    start: one ? 0 : screen.page,
    detail: detail === "one" ? "full" : detail,
  });
  const end = page.start + page.count;
  if (!edit) screen.paged(page.hiddenAfter ? end : 0);
  const children = [];
  const arrow = (text, label, to, w) =>
    ui.row(
      {
        label,
        w: w - GAP,
        onPress: view.Handler(() => screen.move(to)),
      },
      [
        ui.text(text, {
          ...body,
          noWrap: true,
          color: ink(settings, "arrows"),
        }),
      ],
    );
  if (page.start || overflow)
    children.push(arrow("‹", en["strip.previous"], Math.max(0, page.start - 1), previous));
  const available =
    room - (page.start || overflow ? previous : 0) - (page.hiddenAfter || overflow ? next : 0);
  for (const group of groups.slice(page.start, end)) {
    if (group !== groups[page.start] && separator)
      children.push(
        ui.text(separator, {
          ...body,
          noWrap: true,
          color: ink(settings, "separator"),
        }),
      );
    let shown = item(settings, group, page.detail, one);
    if (shown.width > available && page.detail === "full")
      shown = item(settings, group, "bar", one);
    if (shown.width > available) shown = item(settings, group, "numbers", one);
    const fields = [];
    for (const field of shown.fields) {
      if (field.role === "bar") {
        const bar = group.row && track(settings, group.row, field.width);
        if (bar) fields.push(bar);
        continue;
      }
      const shrink = field.role !== "percent" && field.role !== "reset";
      const node = ui.text(field.text, {
        ...body,
        noWrap: true,
        color: ink(settings, field.role, group.row),
        ...(shrink
          ? {
              minW: 0,
              shrink: true,
              truncate: true,
            }
          : {}),
      });
      const number = field.joined && fields.pop();
      fields.push(number ? ui.row({}, [number, node]) : node);
    }
    const help = details(group);
    children.push(
      ui.row(
        {
          gap: GAP,
          minW: 0,
          shrink: true,
          maxW: Math.max(1, available),
          align: "center",
          label: help,
          help,
          ...(edit ? { key: "pill." + group.id } : {}),
          onPress: view.Handler(() => (edit ? edit.select(group) : screen.open())),
        },
        fields,
      ),
    );
  }
  if (page.hiddenAfter || overflow)
    children.push(
      arrow(
        "+" + (page.hiddenAfter || 1) + " ›",
        en["strip.next"],
        page.hiddenAfter ? end : 0,
        next,
      ),
    );
  return ui.row(
    {
      w: "full",
      h: 26,
      px: 12,
      gap: GAP,
      justify: "end",
      align: "center",
      clip: true,
    },
    children,
  );
}
// src/rune/studio-preview.ts
var WIDTH = 316;
var frame = {
  border: "border-weak",
  borderWidth: 1,
  radius: 10,
  fill: "surface-1",
  py: 10,
};
var canDrag = () => !!ui.dragItem && !!ui.dropZone;
function drag(item, label, grip, key, disabled = false) {
  if (!canDrag()) return grip;
  return ui.dragItem(
    {
      key: "drag." + key,
      group: dragGroup(item),
      data: dragData(item),
      label,
      disabled,
    },
    [grip],
  );
}
function draggableAction(item, label, action, disabled = false) {
  if (!canDrag()) return action;
  const grip = ui.row(
    {
      w: 16,
      revealOnHover: true,
    },
    [
      ui.text("⠿", {
        ...body,
        color: "text-weak",
      }),
    ],
  );
  return ui.row(
    {
      hoverGroup: true,
      align: "center",
      gap: 4,
    },
    [drag(item, label, grip, dragData(item), disabled), action],
  );
}
function zone(s, group, key, node, onto) {
  if (!canDrag()) return node;
  return ui.dropZone(
    {
      key,
      group,
      w: "full",
      onDrop: (event) => {
        if (event.group === group) s.drop(event, onto);
      },
    },
    [node],
  );
}
function rowKey(groupId, id) {
  return id.startsWith(groupId + ".") ? id : groupId + "." + id;
}
function panelEditing(s, editors) {
  const compact = s.surface === "collapsed";
  function select(target, node, label, groupId) {
    return ui.row(
      {
        key: "inspect." + target.part + "." + label,
        label: target.part + " · " + label,
        onPress: () => s.select(target, groupId),
        minW: 0,
        shrink: true,
      },
      [node],
    );
  }
  function handles(item, label, content, groupId) {
    const key =
      item.kind === "provider"
        ? "provider:" + groupId
        : item.kind === "row"
          ? "row:" + rowKey(groupId, item.id)
          : dragData(item);
    const width = compact ? 80 : "full";
    const remove = item.kind === "divider" ? "移除分隔线" : "隐藏 " + label;
    const grip = ui.row(
      {
        w: 16,
        revealOnHover: canDrag(),
        label: "移动 " + label,
        onPress: canDrag()
          ? void 0
          : () =>
              s.select(
                {
                  item,
                  part:
                    item.kind === "divider"
                      ? "separator"
                      : item.kind === "provider"
                        ? "provider"
                        : "label",
                },
                groupId,
              ),
      },
      [
        ui.text("⠿", {
          ...body,
          color: "text-weak",
        }),
      ],
    );
    const line = ui.row(
      {
        hoverGroup: true,
        align: "center",
        w: width,
      },
      [
        drag(item, label, grip, key),
        ui.col(
          {
            minW: 0,
            grow: 1,
            shrink: true,
          },
          [content],
        ),
        ui.row(
          {
            key: "hide." + key,
            w: 16,
            revealOnHover: true,
            label: remove,
            onPress: () => s.hide(item),
          },
          [
            ui.text("×", {
              size: 15,
              color: "text-weak",
            }),
          ],
        ),
      ],
    );
    if (!ui.frame) return line;
    return ui.frame(
      {
        w: width,
        keys: ["alt+ArrowUp", "alt+ArrowDown", "Delete"],
        onKey: ({ keyName }) => {
          if (keyName === "Delete") s.hide(item);
          if (keyName === "alt+ArrowUp") s.move(item, -1);
          if (keyName === "alt+ArrowDown") s.move(item, 1);
        },
      },
      [line],
    );
  }
  return {
    heading(group, part, node) {
      return select(
        {
          part,
          item: {
            kind: "provider",
            id: group.providerId,
          },
        },
        node,
        group.id,
      );
    },
    block(group, node) {
      return zone(s, "provider", "drop.provider." + group.id, node, {
        kind: "provider",
        id: group.providerId,
      });
    },
    provider(group, node) {
      const item = {
        kind: "provider",
        id: group.providerId,
      };
      if (!compact) return handles(item, group.title, node, group.id);
      return zone(
        s,
        "provider",
        "drop.provider." + group.id,
        handles(
          item,
          group.title,
          select(
            {
              part: "provider",
              item,
            },
            node,
            group.id,
          ),
          group.id,
        ),
        item,
      );
    },
    row(group, id, render) {
      const item = {
        kind: "row",
        owner: group.providerId,
        id,
      };
      const key = rowKey(group.id, id);
      const selected = s.studio.selection;
      const rename =
        selected.state === "inspect" &&
        selected.target.part === "label" &&
        selected.target.item?.kind === "row" &&
        selected.target.item.id === id &&
        selected.groupId === group.id &&
        s.tree.rename(id);
      const label = s.lines.find((line) => line.id === id)?.label ?? id;
      const node = render((part, field) => {
        if (part === "label" && rename)
          return editors.field(
            "editor.sidebar." + key + ".name",
            "重命名 " + label,
            s.settings.sidebar.names[id] ?? "",
            (text) => s.apply(rename.apply(text)),
            false,
            label,
            {
              width: 80,
              submit: s.overview,
            },
          );
        return select(
          {
            part,
            item,
          },
          field,
          key,
          group.id,
        );
      });
      return zone(
        s,
        dragGroup(item),
        "drop.row." + group.id + "." + id,
        handles(item, label, node, group.id),
        item,
      );
    },
    divider(next, node) {
      const slot = s.breaks.get(next.providerId);
      if (slot === void 0) return node;
      const item = {
        kind: "divider",
        slot,
      };
      const line = ui.col(
        {
          key: "divider." + slot,
          py: 6,
          w: "full",
          label: "分隔线",
          onPress: () =>
            s.select({
              part: "separator",
              item,
            }),
        },
        [node],
      );
      return zone(
        s,
        "provider",
        "drop.divider." + slot,
        handles(item, "分隔线", line, next.id),
        item,
      );
    },
    session: (node) => select({ part: "session" }, node, "会话"),
  };
}
function sidebar(s, screen, editors) {
  const compact = s.surface === "collapsed";
  const toggle = () =>
    s.state.navigate(studioFor(compact ? "sidebar" : "collapsed", s.studio.preview));
  const title = compact ? "▸ 配额" : sidebarTitle(s.settings.words).replace("▼", "▾");
  const edit = panelEditing(s, editors);
  return ui.col(
    {
      ...frame,
      w: WIDTH,
      px: 8,
      gap: 8,
    },
    [
      ui.row(
        {
          align: "center",
          justify: "between",
          w: "full",
        },
        [
          ui.row(
            {
              pl: 16,
              align: "center",
              label: compact ? "展开配额" : "折叠配额",
              onPress: toggle,
              key: "flip",
            },
            [
              ui.text(title, {
                ...body,
                weight: "semibold",
                color: ink(s.settings, "title"),
              }),
            ],
          ),
          ...(compact
            ? []
            : [
                ui.button({
                  text: "编辑标题",
                  variant: "ghost",
                  size: "small",
                  onPress: () => s.select({ part: "title" }),
                }),
              ]),
        ],
      ),
      ...(compact ? [rail(screen, toggle, edit)] : expanded(screen, 268, edit)),
    ],
  );
}
function hiddenTray(s) {
  const vertical = s.surface === "sidebar" || s.surface === "collapsed";
  const children = [
    ui.text("已隐藏", {
      ...body,
      color: "text-weak",
      weight: "medium",
    }),
  ];
  for (const item of s.hidden) {
    if (item.kind === "divider") continue;
    const title =
      s.lines.find((line) => line.id === item.id)?.label ??
      s.snapshot?.providers.flatMap((p) => p.rows).find((row) => row.id === item.id)?.label ??
      item.id;
    const owner = item.kind === "row" && s.lines.find((line) => line.id === item.owner);
    const label = owner ? owner.label + " / " + title : title;
    const restore =
      item.kind === "row"
        ? ui.row(
            {
              gap: 6,
              align: "center",
            },
            [
              ui.switch({
                key: "editor." + s.surface + "." + item.id,
                checked: false,
                label: "恢复 " + label,
                onChange: ({ checked }) => {
                  if (checked) s.apply(s.tree.toggleHidden(item.id));
                },
              }),
              ui.text(label, {
                ...body,
                truncate: true,
                shrink: true,
              }),
            ],
          )
        : ui.button({
            key: "restore." + item.id,
            text: "+ " + label,
            label: "恢复 " + label,
            size: "small",
            variant: "ghost",
            onPress: () => s.apply(s.tree.toggleHidden(item.id)),
          });
    children.push(vertical ? draggableAction(item, label, restore) : restore);
  }
  let tray = ui.col(
    {
      ...frame,
      px: 10,
      w: "full",
      gap: 4,
    },
    children,
  );
  if (vertical) {
    if (s.surface === "sidebar") {
      for (const [id, rows] of s.placement.rows)
        if (rows.length) tray = zone(s, "row:" + id, "hidden.row." + id, tray);
    }
    tray = zone(s, "provider", "hidden.provider", tray);
  }
  return tray;
}
function preview(s, editors, view) {
  const { studio, surface, snapshot, settings } = s;
  const level =
    studio.preview === "Warning" ? "warning" : studio.preview === "Low" ? "low" : void 0;
  const color = level && (settings.colors[level] ?? ROLE_THEME[level]);
  const sample = color
    ? {
        ...settings,
        colors: {
          ...settings.colors,
          good: color,
          warning: color,
          low: color,
        },
      }
    : settings;
  const displaySnapshot =
    surface === "sidebar" && settings.sidebar.sessionTokens && snapshot && !snapshot.sessionTokens
      ? {
          ...snapshot,
          sessionTokens: {
            input: 42,
            cachedInput: 0,
            output: 7,
          },
        }
      : snapshot;
  const screen = displaySnapshot
    ? {
        ...s.screen,
        state: "ready",
        message: void 0,
        snapshot: displaySnapshot,
        settings: sample,
      }
    : s.screen;
  const actions = [];
  const none = ui.text(en["limits.none"], {
    ...body,
    color: "text-weak",
    wrap: true,
  });
  let mock;
  if (surface === "statusLine") {
    const shown = strip(
      {
        ...screen,
        page: studio.start,
        move: (start) =>
          s.navigate({
            start,
            selection: {
              state: "inspect",
              target: { part: "arrows" },
            },
          }),
      },
      view,
      WIDTH,
      {
        overflow: studio.overflow === "simulate",
        select: (group) =>
          s.select({
            part: "statusName",
            item: {
              kind: "provider",
              id: group.providerId,
            },
          }),
      },
    );
    mock = ui.col(
      {
        ...frame,
        w: WIDTH,
      },
      [shown ?? none],
    );
    actions.push(
      ui.row(
        {
          align: "center",
          gap: 8,
        },
        [
          ui.text("溢出", body),
          ui.switch({
            key: "overflow",
            label: "溢出",
            checked: studio.overflow === "simulate",
            onChange: ({ checked }) =>
              s.navigate({
                overflow: checked ? "simulate" : "natural",
                start: 0,
              }),
          }),
        ],
      ),
    );
  } else if (surface === "toast") {
    const sentences = snapshot
      ? toastSentences(
          toastInput(snapshot, settings, {
            width: 66,
            nowMs: Date.now(),
          }),
        )
      : [];
    mock = ui.col(
      {
        ...frame,
        w: WIDTH,
        px: 12,
        gap: 6,
      },
      [
        ui.text(en["toast.title"], {
          ...body,
          weight: "semibold",
        }),
        ...(sentences.length
          ? sentences.map((sentence) =>
              ui.text(sentence, {
                ...body,
                wrap: true,
              }),
            )
          : [none]),
      ],
    );
    actions.push(
      ui.button({
        text: "测试浮动提示",
        size: "small",
        disabled: !sentences.length,
        onPress: () => screen.testToast(sentences.join("\n"), settings.toast.seconds),
      }),
    );
  } else {
    mock = sidebar(s, screen, editors);
    const insert = { kind: "insert" };
    if (surface === "sidebar") {
      const disabled = s.breaks.size >= s.placement.providers.length;
      actions.push(
        draggableAction(
          insert,
          "分隔线",
          ui.button({
            text: "+ 分隔线",
            size: "small",
            variant: "ghost",
            disabled,
            onPress: () => s.move(insert, 1),
          }),
          disabled,
        ),
      );
    }
  }
  const known = new Set(snapshot?.providers.map((p) => p.providerId));
  const saved = s.state.draft()?.saved()?.providers ?? [];
  const { providerOrder, hidden, rowOrder } = settings[surface];
  const offline = [
    .../* @__PURE__ */ new Set([
      ...providerOrder,
      ...Object.keys(rowOrder),
      ...hidden.filter((id) => !id.includes(".")),
    ]),
  ]
    .filter((id) => snapshot && id !== "---" && !known.has(id))
    .map((id) => saved.find((p) => p.id === id)?.label ?? id);
  return ui.col(
    {
      w: WIDTH,
      gap: 10,
    },
    [
      mock,
      ui.row(
        {
          gap: 2,
          align: "center",
        },
        [
          ui.text("模拟:", {
            ...body,
            color: "text-weak",
          }),
          ...PREVIEWS.map((value) =>
            ui.pill({
              key: "preview." + value,
              text: value,
              pressed: studio.preview === value,
              onPress: () => s.navigate({ preview: value }),
            }),
          ),
        ],
      ),
      ...actions,
      hiddenTray(s),
      ...(offline.length
        ? [
            ui.text("离线时已保存:" + offline.join(", ") + "(恢复后保留位置)", {
              ...body,
              wrap: true,
              color: "text-weak",
            }),
          ]
        : []),
    ],
  );
}
// src/rune/studio.ts
var titles = {
  sidebar: "侧栏",
  collapsed: "折叠态",
  statusLine: "状态行",
  toast: "浮动提示",
};
var parts = {
  title: "面板标题",
  bar: "进度条",
  empty: "空进度条",
  provider: "服务商",
  account: "账户",
  label: "行标签",
  percent: "百分比",
  reset: "重置时间",
  value: "余额",
  error: "错误",
  separator: "分隔符",
  arrows: "滚动箭头",
  statusName: "服务商",
  runsOut: "耗尽",
  gap: "服务商间距",
  session: "会话 Token",
  good: "余量充裕",
  warning: "警告",
  low: "偏低",
};
var button$1 = (text, onPress, key) =>
  ui.button({
    text,
    onPress,
    key,
    variant: "ghost",
    size: "small",
  });
function preset(s, name, rules, anchor) {
  const key = "preset." + name;
  const draft = s.state.draft();
  const choices = PRESET_CHOICES[name];
  return ui.settingsRow(
    {
      id: anchor ?? key,
      title: name === "layout" ? "布局预设" : name === "words" ? "文字预设" : t(key),
    },
    ui.select({
      key,
      label: t(key),
      value: presetChoice(name, draft.value),
      placeholder: t("settings.custom"),
      maxW: 150,
      options: Object.keys(choices).map((value) => ({
        value,
        label: t(key + "." + value),
      })),
      onChange: ({ value }) =>
        s.state.edit(() => {
          if (!Object.hasOwn(choices, value)) return;
          for (const [path, next] of Object.entries(choices[value])) {
            if (!rules[path]) continue;
            s.state.invalid.delete(path);
            draft.set(path, next);
          }
        }),
    }),
  );
}
function overview(s) {
  const { surface, placement } = s;
  const nodes = [];
  if (surface !== "sidebar" && placement.providers.length) {
    const title = "编辑服务商";
    nodes.push(
      ui.settingsRow(
        {
          id: "choose.provider",
          title,
        },
        ui.select({
          key: "choose.provider",
          label: title,
          placeholder: "选择…",
          maxW: 150,
          options: placement.providers.map((value) => ({
            value,
            label: s.lines.find((line) => line.id === value)?.label ?? value,
          })),
          onChange: ({ value }) =>
            s.select({
              part: surface === "statusLine" ? "statusName" : "provider",
              item: {
                kind: "provider",
                id: value,
              },
            }),
        }),
      ),
    );
  }
  return nodes;
}
function customize(screen, editors, view, rules, actions, field, target) {
  const s = createStudio(screen, rules, target);
  const { studio, surface, state } = s;
  const { selection } = studio;
  const section = SECTIONS.find((section) => section.editor === surface);
  function reset(keys) {
    state.edit(() => {
      for (const key of keys) {
        if (!rules[key]) continue;
        state.invalid.delete(key);
        state.draft().reset(key);
      }
    });
  }
  const toolbar = ui.row(
    {
      gap: 6,
      align: "center",
      justify: "between",
      w: "full",
      wrap: true,
    },
    [
      ui.row(
        { gap: 4 },
        ["sidebar", "statusLine", "toast"].map((key) =>
          ui.pill({
            key: "surface." + key,
            text: titles[key],
            pressed: key === (surface === "collapsed" ? "sidebar" : surface),
            onPress: () => state.navigate(studioFor(key, studio.preview)),
          }),
        ),
      ),
      ui.row(
        {
          gap: 4,
          align: "center",
        },
        [
          button$1("所有颜色", () => s.navigate({ selection: { state: "colors" } })),
          button$1(
            "重置" + titles[surface],
            () => {
              reset([...resetKeys(section, rules), surface + ".show"]);
              s.overview();
            },
            "reset." + surface,
          ),
          actions,
        ],
      ),
    ],
  );
  const anchor =
    target === "studio" ||
    target === "editor." + surface ||
    (target?.startsWith("section.") &&
      SECTIONS.some(
        (section) =>
          "section." + section.id === target &&
          (section.editor || section.preset || section.id === "places"),
      ))
      ? target
      : void 0;
  let title = titles[surface];
  const rows = [];
  function fields(keys) {
    for (const key of keys) if (rules[key]) rows.push(field(key));
  }
  if (selection.state === "overview") {
    if (rules[surface + ".show"]) rows.push(field(surface + ".show", anchor));
    if (section.preset) rows.push(preset(s, section.preset, rules));
    rows.push(...windowControl(s), ...overview(s));
    fields(section.keys);
    if (surface === "sidebar") {
      fields([
        "layout.providerGap",
        "words.detail",
        "words.onlyCurrentModel",
        "words.customProviderPrefix",
      ]);
      rows.push(preset(s, "layout", rules), preset(s, "words", rules));
    } else if (surface === "statusLine")
      fields(["layout.separator", "words.onlyCurrentModel", "words.customProviderPrefix"]);
  } else {
    title =
      selection.state === "colors"
        ? "所有颜色"
        : selection.target.item?.kind === "divider"
          ? "分隔线"
          : parts[selection.target.part];
    if (selection.state === "colors") {
      const keys = COLOR_ROLES.map((role) => "colors." + role);
      rows.push(
        preset(s, "colors", rules, anchor),
        ui.settingsRow(
          {
            id: "reset.colors",
            title: "颜色",
          },
          button$1("重置为 OpenCode 主题", () => reset(keys)),
        ),
      );
      fields(keys);
    } else {
      const { part, item } = selection.target;
      if (
        item &&
        (item.kind === "divider" ||
          part === "label" ||
          part === "provider" ||
          part === "statusName")
      )
        rows.push(...selectedItem(s, item, editors));
      if (surface !== "toast") fields(inspector(part, surface));
    }
  }
  const heading = ui.row(
    {
      align: "center",
      gap: 8,
    },
    [
      ui.text(title, {
        size: 13,
        lineHeight: 16,
        weight: "medium",
      }),
      ...(selection.state === "overview" ? [] : [button$1("← 总览", s.overview)]),
    ],
  );
  return ui.col(
    {
      w: "full",
      gap: 10,
      key: "studio",
    },
    [
      toolbar,
      ui.row(
        {
          w: "full",
          align: "start",
          gap: 16,
          wrap: true,
        },
        [
          preview(s, editors, view),
          ui.col(
            {
              key: "inspector",
              w: 288,
              minW: 288,
              grow: 1,
              shrink: true,
              gap: 12,
            },
            [
              heading,
              ui.settingsList(
                {
                  key: "inspector.rows",
                  w: "full",
                },
                rows,
              ),
            ],
          ),
        ],
      ),
    ],
  );
}
// src/rune/settings.ts
var note = (text, error = false) =>
  ui.text(text, {
    ...body,
    wrap: true,
    color: error ? "status-danger-strong" : "text-weak",
  });
var button = (text, onPress, disabled = false) =>
  ui.button({
    text,
    onPress,
    disabled,
    variant: "ghost",
    size: "small",
  });
var row = (id, title, description, control) =>
  ui.settingsRow(
    {
      id,
      title,
      description,
    },
    control,
  );
var toggle = (key, label, checked, set, disabled = false) =>
  ui.switch({
    key,
    label,
    checked,
    disabled,
    onChange: (event) => set(event.checked),
  });
function title(key) {
  return Object.hasOwn(en, "setting." + key) ? t("setting." + key) : key;
}
function actions(state, draft) {
  const action = state.action();
  const count = draft.count();
  const invalid = state.invalid.size;
  const saving = action.state === "saving";
  const status = count
    ? t(count === 1 ? "settings.unsaved.one" : "settings.unsaved.other", { count })
    : t("settings.unsaved.none");
  return ui.row(
    {
      key: "studio.actions",
      gap: 4,
      align: "center",
    },
    action.state === "confirm"
      ? [
          note(t("settings.discard.title")),
          button("取消", state.cancel),
          button(t("settings.discard"), state.discard),
        ]
      : [
          ...(invalid || count
            ? [note(invalid ? t("settings.invalid") : status, invalid > 0)]
            : []),
          button(t("settings.discard"), state.discard, saving || (!count && !invalid)),
          ui.button({
            text: t("settings.save"),
            variant: "primary",
            size: "small",
            loading: saving && !action.key,
            disabled: saving || !count || !!invalid,
            onPress: () => void state.save(),
          }),
        ],
  );
}
function setting(screen, editors, key, rule, instant = false, compact = false, anchor = key) {
  const state = screen.preferences;
  const draft = state.draft();
  const value = draft.unset(key) ? null : draft.value(key);
  const control = controlFor(key, rule, value);
  const label =
    compact && key.endsWith(".show")
      ? "显示"
      : key === "statusLine.detail"
        ? "详细"
        : key === "toast.seconds"
          ? "秒数"
          : key === "statusLine.autoScrollSeconds"
            ? "自动滚动(秒)"
            : title(key);
  const description = "setting." + key + ".description";
  const parts = [
    Object.hasOwn(en, description) ? t(description) : "",
    TUI_ONLY.has(key) ? t("settings.tuiOnly") : "",
    key,
  ];
  const invalid = state.invalid.get(key);
  const controls = [];
  function set(next) {
    if (instant) {
      state.save(key, next);
      return;
    }
    state.edit(() => {
      state.invalid.delete(key);
      if (next == null) draft.reset(key);
      else draft.set(key, next);
    });
  }
  function reject(text) {
    state.edit(() => state.invalid.set(key, text));
  }
  if (control.kind === "switch")
    controls.push(
      toggle(key, label, value === true, set, instant && state.action().state === "saving"),
    );
  else if (control.kind === "select" || control.kind === "color") {
    const choices = control.options;
    controls.push(
      ui.select({
        key,
        label,
        value: String(value),
        placeholder: t("settings.custom"),
        maxW: compact ? 150 : 230,
        options: choices.map(({ words, value }) => ({
          value: String(value),
          label: Object.hasOwn(en, words.key) ? t(words.key, words.params) : String(value),
        })),
        onChange: (event) => {
          const option = choices.find((item) => String(item.value) === event.value);
          if (option) set(option.value);
        },
      }),
    );
    if (control.kind === "color") {
      const hex = typeof value === "string" && value.startsWith("#") ? value : "";
      const role = key.slice(7);
      controls.push(
        ui.row(
          {
            gap: 6,
            align: "center",
          },
          [
            ui.box({
              w: 16,
              h: 16,
              radius: 4,
              fill: ink(screen.settings, role),
            }),
            editors.field(
              key + ".hex",
              label,
              invalid ?? hex,
              (text) => {
                if (/^#[\da-f]{6}$/iu.test(text)) set(text);
                else if (text === "") set(void 0);
                else reject(text);
              },
              invalid !== void 0,
              "#rrggbb",
            ),
          ],
        ),
      );
    }
  } else if (control.kind === "number" || control.kind === "text") {
    if (control.kind === "number") {
      const range = rangeWords(control);
      if (range) parts.push(t(range.key, range.params));
      if (control.word) parts.push(control.word);
    }
    controls.push(
      editors.field(
        key,
        label,
        invalid ?? String(value ?? ""),
        (text) => {
          if (control.kind === "text") {
            if (text.length <= control.maxLength) set(text);
            else reject(text);
            return;
          }
          const number = text === control.word ? text : typedNumber(control, text);
          if (number === void 0) reject(text);
          else set(number);
        },
        invalid !== void 0,
      ),
    );
  }
  if (invalid !== void 0)
    controls.push(note(t("settings.invalid") + (control.kind === "color" ? " #rrggbb" : ""), true));
  return row(
    anchor,
    (draft.changedKeys().includes(key) ? "• " : "") + label,
    compact
      ? TUI_ONLY.has(key) || key === "toast.layout"
        ? t("settings.tuiOnly")
        : void 0
      : parts.filter(Boolean).join(" · "),
    controls.length === 1 ? controls[0] : ui.col({ gap: 4 }, controls),
  );
}
function providerRows(screen, editors, rules, target) {
  const state = screen.preferences;
  const draft = state.draft();
  const saved = draft.saved();
  const rows = [];
  const off = () => draft.value("providers.off") ?? [];
  for (const provider of saved.providers) {
    const { id, label } = provider;
    const key = "provider." + id;
    const found = screen.snapshot?.providers.find((p) => p.providerId === id);
    const enabled = isTicked(off(), id);
    const description =
      id === "custom"
        ? t(saved.custom.length === 1 ? "providers.defined.one" : "providers.defined.other", {
            count: saved.custom.length,
          })
        : t(!found ? "providers.notFound" : found.error ? "providers.failing" : "providers.found");
    rows.push(
      row(
        key,
        label,
        description,
        toggle(key, t("providers.switch", { name: label }), enabled, (on) =>
          state.edit(() => draft.set(PROVIDERS_KEY, withTick(off(), id, on))),
        ),
      ),
    );
    for (const nested of PROVIDER_KEYS[id] ?? [])
      if (rules[nested] && (enabled || target === nested || state.invalid.has(nested)))
        rows.push(setting(screen, editors, nested, rules[nested]));
  }
  for (const entry of saved.custom) {
    const { id, request, label } = entry;
    const key = "custom." + id;
    const description = [
      draft.changedSinceReview(id) ? t("providers.custom.changed") : "",
      request
        ? t("providers.custom.remote", {
            key: request.key,
            url: request.url,
          })
        : t("providers.custom.local"),
      request?.insecure ? t("providers.custom.insecure") : "",
    ]
      .filter(Boolean)
      .join(" ");
    rows.push(
      row(
        key,
        label,
        description,
        toggle(key, t("providers.switch", { name: label }), draft.customOn(id), (on) =>
          state.edit(() => {
            if (
              draft.saved()?.custom.find((item) => item.id === id)?.fingerprint ===
              entry.fingerprint
            )
              draft.switchCustom(id, on);
          }),
        ),
      ),
    );
  }
  return rows;
}
function renderPage(desktop, screen, editors, view, target) {
  const { ctx, layout } = desktop;
  const state = screen.preferences;
  const page = state.page();
  if (page.state === "idle")
    Promise.resolve().then(() => {
      if (state.page().state === "idle") state.load();
    });
  if (page.state === "error")
    return ui.col({ gap: 8 }, [note(page.message, true), button("重试", () => void state.load())]);
  if (page.state !== "ready") return note(t("settings.loading"));
  const {
    schema: { rules, path },
    draft,
  } = page;
  const copy = (text) => ctx.GetService("System").CopyText(text);
  const content = [];
  const action = state.action();
  if ("message" in action) content.push(note(action.message, action.state === "error"));
  content.push(
    customize(
      screen,
      editors,
      view,
      rules,
      actions(state, draft),
      (key, anchor) => setting(screen, editors, key, rules[key], false, true, anchor),
      target,
    ),
  );
  for (const section of SECTIONS) {
    const { id } = section;
    if (section.editor || section.preset || id === "places") continue;
    const heading = "section." + id;
    const reset =
      section.instant || id === "file" || id === "opencode"
        ? void 0
        : ui.button({
            key: "reset." + id,
            text: t("settings.resetSection"),
            size: "small",
            variant: "ghost",
            onPress: () =>
              state.edit(() => {
                for (const key of resetKeys(section, rules)) {
                  state.invalid.delete(key);
                  draft.reset(key);
                }
                if (id === "providers") draft.discardSwitches();
              }),
          });
    const rows = [row(heading, t(heading), t(heading + ".description"), reset)];
    if (id === "providers") rows.push(...providerRows(screen, editors, rules, target));
    else
      for (const { key, rule } of sectionRows(section, rules))
        rows.push(setting(screen, editors, key, rule, section.instant));
    if (id === "checking") {
      const prices = state.prices();
      rows.push(
        row(
          "prices",
          "models.dev",
          "message" in prices ? prices.message : void 0,
          button("刷新价格", () => void state.download(), prices.state === "saving"),
        ),
      );
    }
    if (id === "plugin") {
      for (const key of ["notices", "status"]) {
        const info = state.info[key];
        rows.push(
          row(
            "plugin." + key,
            t("plugin." + key),
            info.state === "loading"
              ? t("settings.loading")
              : info.state === "error"
                ? info.message
                : info.text,
            key === "status" && info.state === "ready"
              ? button(t("plugin.copy"), () => copy(info.text))
              : void 0,
          ),
        );
      }
      rows.push(
        row(
          "reload",
          "重新加载设置与安装报告",
          void 0,
          button("重新加载", () => void state.load(), action.state === "saving"),
        ),
      );
    }
    if (id === "file") {
      if (isSettingsFilePath(path))
        rows.push(
          row(
            "file.path",
            "settings.jsonc",
            path,
            button(t("file.copyPath"), () => copy(path)),
          ),
        );
      for (const key of fileOnlyKeys(rules))
        rows.push(
          row(
            key,
            title(key),
            key + " · " + t("file.default", { value: JSON.stringify(rules[key].default) ?? "—" }),
          ),
        );
    }
    if (id === "opencode") {
      const visible = layout.PanelState("quota", screen.sessionID) === "visible";
      rows.push(
        row(
          "opencode.panel",
          t("opencode.panel"),
          "显示或隐藏本会话中的配额。",
          toggle(
            "opencode.panel",
            t("opencode.panel"),
            visible,
            () => layout.TogglePanel("quota"),
            !screen.sessionID || !screen.settings.sidebar.show,
          ),
        ),
        row(
          "opencode.theme",
          t("opencode.theme"),
          t("opencode.theme.description") + "(设置 → 外观)",
        ),
      );
    }
    content.push(ui.settingsList({ key: heading }, rows));
  }
  return ui.col(
    {
      gap: 16,
      w: "full",
      minW: 0,
    },
    content,
  );
}
function registerSettings(desktop, editors) {
  const { ctx, current } = desktop;
  let contribution;
  let signature = "";
  let previousRules;
  let previousSettings;
  let check;
  let probe = "rendered";
  let visible = true;
  const visibility = ctx.GetService("App").VisibilityChanged?.Connect((shown) => {
    visible = shown;
    probe = "rendered";
  });
  function stopChecking() {
    if (check !== void 0) clearInterval(check);
    check = void 0;
    probe = "rendered";
  }
  function watch(state) {
    if (!state?.draft()?.count() || state.previewMode() === "suspended") {
      stopChecking();
      return;
    }
    if (check !== void 0) return;
    check = setInterval(() => {
      if (!visible) return;
      if (probe === "waiting") {
        stopChecking();
        editors.detach();
        state.setPreview("suspended");
        return;
      }
      probe = "waiting";
      contribution?.Refresh();
    }, 750);
  }
  function register() {
    const screen = current();
    watch(screen?.preferences);
    const page = screen?.preferences.page();
    const saved = screen?.preferences.draft()?.saved() ?? screen?.snapshot?.settings;
    const rules = page?.state === "ready" ? page.schema.rules : SETTINGS_SCHEMA;
    if (contribution && previousRules === rules && previousSettings === saved) {
      contribution.Refresh();
      return;
    }
    previousSettings = saved;
    previousRules = rules;
    const providers = saved?.providers ?? [];
    const custom = saved?.custom ?? [];
    const next = JSON.stringify([rules, providers, custom.map(({ id, label }) => [id, label])]);
    if (contribution && signature === next) {
      contribution.Refresh();
      return;
    }
    signature = next;
    const entries = desktopSettingsIndex(
      rules,
      {
        providers,
        custom,
      },
      t,
    ).map(({ id, title, description, key, keywords, section }) => ({
      id,
      title,
      description,
      keywords: [key, section, ...(keywords ?? [])].filter(Boolean).join(" "),
    }));
    entries.unshift({
      id: "studio",
      title: "自定义",
      keywords: "sidebar collapsed toast status line preview drag reorder divider hidden",
    });
    contribution?.Withdraw();
    contribution = ctx.AddSettingsPage({
      id: "quota",
      title: t("settings.title"),
      description: t("settings.intro"),
      icon: "window-analytics",
      entries,
      render(view, props) {
        probe = "rendered";
        const shown = current();
        if (shown?.preferences.previewMode() === "suspended")
          Promise.resolve().then(() => shown.preferences.setPreview("active"));
        return editors.render(() =>
          shown
            ? renderPage(desktop, shown, editors, view, props.target)
            : note(t("settings.unavailable"), true),
        );
      },
    });
  }
  register();
  return {
    Refresh: register,
    Withdraw() {
      stopChecking();
      visibility?.Disconnect();
      contribution?.Withdraw();
    },
  };
}
// src/rune/side-width.ts
var MIN_SIDE = 320;
var RAIL = 52;
var DEFAULT_NAVIGATION = 240;
function widthStep(held, widths, shows, measured, event = "measure") {
  if (shows === "compact")
    return {
      held: held.state === "expanding" ? held : { state: "compact" },
      widths,
    };
  const width = Math.round(measured);
  if (!Number.isFinite(width) || width <= RAIL)
    return {
      held,
      widths,
    };
  const next = {
    state: shows,
    width,
  };
  if (held.state === "resizing" && held.tab === shows)
    return {
      held: width === held.from && event !== "settled" ? held : next,
      widths,
    };
  if (held.state === "compact" && shows === "quota")
    return {
      held: next,
      widths: {
        ...widths,
        quota: width,
      },
    };
  if (held.state === shows) {
    const delta = Math.abs(held.width - width);
    if (!delta || event === "viewport" || delta === DEFAULT_NAVIGATION)
      return {
        held: next,
        widths,
      };
    return {
      held: next,
      widths: {
        ...widths,
        [shows]: width,
      },
    };
  }
  if (held.state === "unseen")
    widths = {
      ...widths,
      other: width,
    };
  if (shows === "other" && !widths.other)
    return {
      held: next,
      widths: {
        ...widths,
        other: width,
      },
    };
  const target = widths[shows];
  if (target ? width === target : width <= MIN_SIDE)
    return {
      held: next,
      widths,
    };
  return {
    held: {
      state: "resizing",
      tab: shows,
      from: width,
    },
    widths,
    resize: target,
  };
}
function createSideWidth(plugin, layout) {
  const sessions = /* @__PURE__ */ new Map();
  let widths = {
    quota: 0,
    other: 0,
  };
  let pending;
  function cancel() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.session.held = { state: "hidden" };
    pending = void 0;
  }
  function mode(sessionID, session, visible) {
    if (layout.Narrow() || layout.RegionOpen?.(sessionID) === false) return;
    if (visible && session.panel === "compact") return "compact";
    if (visible && session.panel === "split") return "other";
    if (
      layout
        .StoredPanels?.(sessionID)
        .some((key) => key !== plugin + ":quota" && layout.PanelState(key, sessionID) === "visible")
    )
      return "other";
    if (visible && session.panel === "side") return "quota";
  }
  function schedule(sessionID, session, tab, target) {
    pending = {
      session,
      timer: setTimeout(() => {
        if (mode(sessionID, session, layout.PanelState("quota", sessionID) === "visible") !== tab) {
          cancel();
          return;
        }
        layout.ResizeSide?.(target);
        pending = {
          session,
          timer: setTimeout(() => {
            pending = void 0;
            const width = layout.SideWidth?.() ?? 0;
            session.held =
              Number.isFinite(width) && width > RAIL
                ? widthStep(session.held, widths, tab, width, "settled").held
                : { state: "hidden" };
          }, 1),
        };
      }, 0),
    };
  }
  function observe(sessionID, session, visible, source) {
    if (!layout.SideWidth || !layout.ResizeSide || !layout.StoredPanels) return;
    const shows = mode(sessionID, session, visible);
    if (!shows) {
      cancel();
      if (session.held.state !== "unseen") session.held = { state: "hidden" };
      return;
    }
    const width = layout.SideWidth();
    if (source === "panel" && session.viewport !== void 0 && session.held.state === shows) return;
    const step = widthStep(
      session.held,
      widths,
      shows,
      width,
      source === "viewport" ? "viewport" : "measure",
    );
    if (step.held === session.held) return;
    cancel();
    session.held = step.held;
    widths = step.widths;
    if (step.resize !== void 0 && step.held.state === "resizing")
      schedule(sessionID, session, step.held.tab, step.resize);
  }
  return {
    cancel,
    toggle(sessionID, compact) {
      const session = sessions.get(sessionID);
      if (!session || session.panel === "bottom" || session.panel === "split") return;
      cancel();
      session.held = { state: compact ? "compact" : "expanding" };
      session.panel = "compact";
    },
    panel(sessionID, props, compact) {
      if (!props.active || props.placement === "mobile" || !props.pane) return;
      const session = sessions.get(sessionID) ?? { held: { state: "unseen" } };
      session.panel = props.pane === "side" && compact ? "compact" : props.pane;
      sessions.set(sessionID, session);
      observe(sessionID, session, true, "panel");
    },
    window(sessionID, width) {
      const visible = layout.PanelState("quota", sessionID) === "visible";
      const session = sessions.get(sessionID);
      if (!session?.panel) {
        if (visible) {
          layout.SideWidth?.();
          sessions.set(sessionID, {
            held: { state: "unseen" },
            viewport: width,
          });
        }
        return visible;
      }
      const resized = session.viewport !== void 0 && width !== void 0 && width !== session.viewport;
      session.viewport = width;
      observe(sessionID, session, visible, resized ? "viewport" : "window");
      return visible;
    },
  };
}
// src/tui/toasts.ts
/** While the Toast page shows, a new copy of its preview comes this often (see above)... */
var PREVIEW_STEP_MS = 1e3;
/** ...and lasts this long: past the next copy, and short once the page closes. */
var PREVIEW_COPY_MS = 3e3;
/** A copy of the preview shown this long replaces it and closes right away. */
var PREVIEW_CLOSE_MS = 1;
/** What a toast without a title keeps right of its text: OpenCode's close "x", 2 columns in. */
var CLOSE_ROOM = 3;
/**
 * The columns of a quota toast's text: OpenCode's toast is at most 60 columns and 6 fewer than
 * the terminal, inside a border and 2 columns of padding on each side; a toast without a title
 * has its close "x" beside the text.
 */
function toastRoom(terminalWidth) {
  return Math.min(60, terminalWidth - 6) - 6 - CLOSE_ROOM;
}
function wantsTurnToast(display, trigger, anyLow) {
  if (trigger === "compaction") return display.toast.afterCompaction;
  if (trigger === "question") return display.toast.afterQuestion;
  return display.toast.afterReply === "always" || (display.toast.afterReply === "low" && anyLow);
}
/** `toast.resetNotice` asks for a notice of this reset: every reset, or only weekly ones. */
function wantsResetNotice(display, notice) {
  if (!display.toast.show) return false;
  const setting = display.toast.resetNotice;
  return setting === "all" || (setting === "weekly" && notice.window === "week");
}
/**
 * "Weekly quota reset: Claude (work) Weekly is available again (100% left).": the row under its
 * toast name, else its label, with the percent it had at the reset in the percent words.
 * The row is the notice's account's: several accounts can share a row id. Undefined when the
 * provider no longer has the row.
 */
function resetMessage(notice, snapshot, display, nowMs) {
  const provider = snapshot.providers.find((item) => item.providerId === notice.providerId);
  const row = provider?.rows.find(
    (item) => item.id === notice.rowId && item.account === notice.account,
  );
  if (!provider || !row) return void 0;
  const item = visibleRow(
    {
      ...row,
      percentRemaining: notice.percentRemaining,
    },
    display.toast.names,
  );
  const place = {
    words: display.words,
    nowMs,
    names: "label",
    percent: "words",
  };
  const facts = rowFacts(item, { rows: [item] }, place);
  let title = notice.account ? `${provider.label} (${notice.account})` : provider.label;
  if (provider.providerId === "quota-providers" && display.words.customProviderPrefix === false)
    title =
      visibleGroups(
        snapshot,
        {
          ...display,
          toast: {
            ...display.toast,
            hidden: [],
          },
        },
        "toast",
        {
          ...display.words,
          onlyCurrentModel: false,
          detail: "detailed",
        },
      ).find((group) => group.rows.some((item) => item.row === row))?.title ?? title;
  return `${WINDOWS[notice.window].label} 配额已重置：${title} ${facts.name} 现已可用（${facts.value}）。`;
}
function createToasts(host) {
  const now = host.now ?? Date.now;
  /** Notices from before this TUI started were news to the TUI that saw them then. */
  const startedAtMs = now();
  const shownNotices = /* @__PURE__ */ new Set();
  /** The "every provider fails" toast shows once until some provider answers again, by key. */
  const allFailShown = /* @__PURE__ */ new Set();
  /** Turns whose toast is being made; reset notices wait for them. */
  let turnsRunning = 0;
  /** Reset notices to show, each with the snapshot it came in. */
  let waitingNotices = [];
  /** The Toast page's preview, until the page closes or a newer preview replaces it. */
  let preview;
  /** Shows the waiting reset notices the settings still ask for, worded as they are now. */
  function showNotices() {
    if (turnsRunning > 0 || waitingNotices.length === 0) return;
    const messages = waitingNotices.flatMap(({ notice, snapshot }) => {
      const display = host.display(snapshot);
      if (!wantsResetNotice(display, notice)) return [];
      const message = resetMessage(notice, snapshot, display, now());
      return message ? [message] : [];
    });
    waitingNotices = [];
    if (messages.length === 0) return;
    host.show({
      variant: "success",
      title: "配额可用",
      message: messages.join("\n"),
      duration: host.display().toast.seconds * 1e3,
    });
  }
  /** Shows a quota toast of `input`'s lines; nothing when they have no text. */
  function showQuota(variant, input, seconds) {
    const lines = toastLines(input);
    const message = lines.map(lineText).join("\n");
    if (message)
      host.show(
        {
          variant,
          message,
          duration: seconds * 1e3,
        },
        lines,
        input,
      );
  }
  /** A quota toast now: the Toast surface's rows, as wide as the toast's text. */
  function quotaInput(snapshot, display) {
    return toastInput(snapshot, display, {
      nowMs: now(),
      width: toastRoom(host.terminalWidth()),
    });
  }
  /**
   * Shows a new copy of `open` while its last copy is on screen, then checks again in a second.
   * Until its newest copy is seen on screen it adds none: that copy may be held back or replaced
   * (see above).
   */
  function keepPreview(open) {
    if (preview !== open) return;
    if (open.next?.onScreen()) {
      open.shown = open.next;
      open.next = void 0;
    }
    const visible = open.shown?.onScreen() ?? false;
    host.previewVisible?.(visible);
    if (open.next === void 0) {
      if (!visible) return;
      open.next = host.show(
        {
          ...open.toast,
          duration: PREVIEW_COPY_MS,
        },
        open.lines,
      );
    }
    open.timer = setTimeout(() => keepPreview(open), PREVIEW_STEP_MS);
  }
  /** Closes the Toast page's preview when it is still on screen; another toast stays. */
  function closePreview() {
    const open = preview;
    preview = void 0;
    if (!open) return;
    clearTimeout(open.timer);
    host.previewVisible?.(false);
    if (!open.shown?.onScreen() && !open.next?.onScreen()) return;
    host.show(
      {
        ...open.toast,
        duration: PREVIEW_CLOSE_MS,
      },
      open.lines,
    );
  }
  async function turnToast(trigger, sessionID) {
    const snapshot = await host.quota.refresh("turn", sessionID);
    const display = host.display(snapshot);
    if (!snapshot || !display.toast.show) return;
    const input = quotaInput(snapshot, display);
    const allFail =
      snapshot.providers.length > 0 && snapshot.providers.every((provider) => provider.error);
    const allFailKey = host.allFailKey?.(sessionID) ?? "";
    if (!allFail) allFailShown.delete(allFailKey);
    if (
      wantsTurnToast(
        display,
        trigger,
        input.groups.some((group) =>
          group.rows.some(
            ({ row }) =>
              row.percentRemaining !== void 0 &&
              levelOf(row.percentRemaining, display.colors) !== "good",
          ),
        ),
      )
    ) {
      showQuota("info", input, display.toast.seconds);
      return;
    }
    if (allFail && display.toast.whenAllFail && !allFailShown.has(allFailKey)) {
      allFailShown.add(allFailKey);
      const failing = input.groups.filter((group) => group.error);
      showQuota(
        "error",
        {
          ...input,
          groups: failing,
          sessionTokens: void 0,
        },
        display.toast.seconds,
      );
    }
  }
  return {
    async afterTurn(trigger, sessionID) {
      if (host.isChildSession(sessionID)) return;
      turnsRunning += 1;
      try {
        await turnToast(trigger, sessionID);
      } finally {
        turnsRunning -= 1;
        showNotices();
      }
    },
    showResetNotices(snapshot) {
      const display = host.display(snapshot);
      for (const notice of snapshot.resetNotices) {
        if (shownNotices.has(notice.id)) continue;
        shownNotices.add(notice.id);
        if (!wantsResetNotice(display, notice) || notice.atMs < startedAtMs) continue;
        waitingNotices.push({
          notice,
          snapshot,
        });
      }
      showNotices();
    },
    preview(sessionID, intent) {
      const snapshot = host.quota.snapshot(sessionID);
      const display = host.display(snapshot);
      const lines =
        snapshot && (display.toast.show || intent === "test")
          ? toastLines(quotaInput(snapshot, display))
          : [];
      const message = lines.map(lineText).join("\n");
      if (!message) {
        closePreview();
        return;
      }
      const old = preview;
      clearTimeout(old?.timer);
      const toast = {
        variant: "info",
        message,
        duration: display.toast.seconds * 1e3,
      };
      const open = {
        toast,
        lines,
        shown: void 0,
        next: void 0,
        timer: void 0,
      };
      if (old?.shown?.onScreen() && old.next !== void 0 && !old.next.onScreen()) {
        open.shown = old.shown;
        open.next = old.next;
      } else open.next = host.show(toast, lines);
      preview = open;
      queueMicrotask(() => keepPreview(open));
    },
    closePreview,
    cancel() {
      for (const { notice } of waitingNotices) shownNotices.delete(notice.id);
      waitingNotices = [];
    },
  };
}
// src/tui/turn-events.ts
function eventSessionID(event) {
  const sessionID = event.data?.sessionID;
  return typeof sessionID === "string" && sessionID ? sessionID : void 0;
}
function eventToolCallID(event) {
  const id = event.data?.id;
  return typeof id === "string" ? id : void 0;
}
/** Listens to the turn events until the returned stop. */
function listenForTurns(on, listeners) {
  const questionToolCalls = /* @__PURE__ */ new Set();
  const afterTurn = (event, trigger) => {
    const sessionID = eventSessionID(event);
    if (sessionID) listeners.afterTurn(trigger, sessionID, event);
  };
  const stops = [
    on("session.execution.succeeded", (event) => afterTurn(event, "reply")),
    on("session.compaction.ended", (event) => afterTurn(event, "compaction")),
    on("session.step.ended", (event) => {
      const sessionID = eventSessionID(event);
      if (sessionID) listeners.stepEnded(sessionID, event);
    }),
    on("session.tool.input.started", (event) => {
      const id = eventToolCallID(event);
      if (event.data?.name === "question" && id) questionToolCalls.add(id);
    }),
    on("session.tool.success", (event) => {
      const id = eventToolCallID(event);
      if (id && questionToolCalls.delete(id)) afterTurn(event, "question");
    }),
    on("session.tool.failed", (event) => {
      const id = eventToolCallID(event);
      if (id) questionToolCalls.delete(id);
    }),
  ];
  return () => {
    for (const stop of stops) stop();
    questionToolCalls.clear();
  };
}
// src/rune/surfaces.ts
function accountLabel(group, groups) {
  function candidates(account) {
    return [
      account,
      ...account
        .split(/[-_.@ ]+/u)
        .reverse()
        .map((part) => sliceColumns(part, 5)),
      Array.from(account).slice(-5).join(""),
    ].map((part) => truncateColumns(part, 5));
  }
  const siblings = groups.filter((g) => g.providerId === group.providerId && g.account);
  const taken = new Set(
    siblings.filter((g) => g.id !== group.id).flatMap((g) => candidates(g.account)),
  );
  for (const label of candidates(group.account ?? ""))
    if (label && !taken.has(label) && !/^#\d+$/u.test(label)) return label;
  const reserved = new Set(siblings.map((g) => g.account));
  let number = 0;
  for (const sibling of siblings) {
    let label;
    do {
      number++;
      label = number <= 9999 ? "#" + number : number.toString(36).padStart(5, "0");
    } while (reserved.has(label));
    if (sibling.id === group.id) return label;
  }
  return "";
}
function pillLabel(group, groups, composer = false) {
  const { row } = group;
  const name = composer ? truncateColumns(row?.name ?? "", 7) : (row?.name ?? "");
  const budget = Math.max(11, composer ? 26 - columnsOf(name) - columnsOf(row?.value ?? "") : 14);
  const title =
    group.account && group.title !== group.name && columnsOf(group.title) > budget
      ? truncateColumns(group.name, Math.max(3, budget - 8)) +
        " (" +
        accountLabel(group, groups) +
        ")"
      : truncateColumns(group.title, budget);
  if (row?.percent === void 0)
    return truncateColumns(
      pickedText(
        {
          ...group,
          title,
        },
        en["panel.notChecked"],
      ),
      composer ? 26 : 18,
    );
  return pickedText(
    {
      ...group,
      title,
      row: {
        ...row,
        name,
        pace: void 0,
      },
    },
    en["panel.notChecked"],
    composer,
  );
}
function addSurfaces(desktop, side) {
  const { ctx, current, layout } = desktop;
  const open = () => current()?.open();
  function settings() {
    const dialog = ctx.GetService("Dialog");
    if (dialog.IsOpen("quota")) dialog.Close();
    layout.OpenSettings("quota");
  }
  const i18n = ctx.GetService("I18n");
  let windowWidth;
  let resize = 0;
  const dialog = ctx.AddDialog({
    id: "quota",
    title: en["window.title"],
    size: "x-large",
    render(view) {
      const screen = current();
      if (!screen) return null;
      const width = windowWidth
        ? Math.max(160, Math.min(880, windowWidth - 32))
        : layout.Narrow()
          ? 320
          : 480;
      return view.Memo(
        "quota-status",
        screen.version + ":" + width + ":" + resize + ":" + screen.dialog.version(),
        () => screen.dialog.render(screen, width, i18n, settings),
      );
    },
  });
  return [
    addPanel(desktop, side),
    ctx.AddTitlebarItem({
      id: "quota",
      run: open,
      show() {
        const screen = current();
        if (!screen?.snapshot || !screen.settings.collapsed.show) return null;
        const groups = pickedGroups(screen.snapshot, screen.settings, "collapsed", Date.now());
        if (!groups.length) return null;
        const text = groups
          .slice(0, 2)
          .map((group) => pillLabel(group, groups))
          .join(" · ");
        const label =
          groups.length > 2
            ? en["titlebar.more"]
                .replace("{{text}}", text)
                .replace("{{count}}", String(groups.length - 2))
            : text;
        const alert = groups.some((group) => group.error || group.row?.level === "low");
        return {
          label,
          title: en["window.title"] + " · " + groups.map(details).join(" · "),
          icon: alert ? "warning" : "window-analytics",
        };
      },
    }),
    ctx.AddComposerPill({
      id: "quota",
      show(props) {
        const screen = current(props);
        if (!screen?.sessionID || !screen.snapshot || !composerPillShows(screen.settings))
          return null;
        const group = currentModelPick(screen.snapshot, screen.settings, Date.now());
        return group
          ? {
              label: pillLabel(
                group,
                pickedGroups(screen.snapshot, screen.settings, "statusLine", Date.now()),
                true,
              ),
              title: details(group),
              icon: group.error || group.row?.level === "low" ? "warning" : "status",
              tone: groupTone(group),
            }
          : null;
      },
      run: (props) => current(props)?.open(),
    }),
    ctx.AddSlot({
      id: "quota",
      at: "window.bottom",
      render(view, props) {
        const width = props.width && props.width > 0 ? Math.floor(props.width) : void 0;
        if (windowWidth !== width) {
          windowWidth = width;
          resize++;
          dialog.Refresh();
        }
        const screen = current(props);
        if (!screen) return null;
        const panelOnScreen = !!screen.sessionID && side.window(screen.sessionID, width);
        if (
          !statusStripShows(screen.settings, {
            home: !screen.sessionID,
            panelOnScreen,
          })
        )
          return null;
        return view.Memo("quota-strip", screen.version + ":" + resize, () =>
          strip(screen, view, width ?? 800),
        );
      },
    }),
    ctx.AddCommand({
      id: "settings",
      title: "配额设置",
      run: settings,
    }),
    ctx.AddCommand({
      id: "usage",
      title: "配额用量",
      run: () => current()?.open("cost"),
    }),
    ctx.AddCommand({
      id: "quota",
      title: en["command.quota"],
      run: open,
    }),
    ctx.AddCommand({
      id: "refresh",
      title: "配额 · " + en["window.refresh"],
      run: () => current()?.refresh(),
    }),
    dialog,
  ];
}
/** Turn listeners and visible toasts follow the route. The window remembers past announcements. */
function createWindowToasts(ctx) {
  const toast = ctx.GetService("Toast");
  const sessions = ctx.GetService("Sessions");
  let route;
  const snapshot = () => route?.quota.snapshot(route.scope.directory, route.scope.sessionID);
  const pending = /* @__PURE__ */ new Set();
  const waiting = /* @__PURE__ */ new Set();
  const toasts = createToasts({
    quota: {
      snapshot,
      async refresh(reason, id) {
        const started = route;
        if (!started || !started.active() || id !== started.scope.sessionID) return;
        const { scope, quota } = started;
        let release;
        const detached = new Promise((resolve) => {
          release = resolve;
        });
        waiting.add(release);
        try {
          await Promise.race([quota.refresh(scope.directory, id, reason), detached]);
          if (started === route && started.active() && !quota.failure(scope.directory))
            return snapshot();
        } finally {
          waiting.delete(release);
        }
      },
    },
    display(value) {
      const folder = value?.noticeFolder;
      if (!folder) return surfaceSettings(value ?? snapshot(), route?.preview());
      if (
        targetServer(folder.server) !== targetServer(route?.scope.server) ||
        folder.directory !== route?.scope.directory
      )
        return surfaceSettings(folder.latest);
      return surfaceSettings(snapshot() ?? folder.latest, route?.preview());
    },
    terminalWidth: () => 66,
    isChildSession: () => !!sessions.Routed()?.parentId,
    allFailKey: () =>
      route ? targetServer(route.scope.server) + ":" + (route.scope.directory ?? "") : "",
    show({ title, message, variant, duration }, _lines, input) {
      if (!route) return;
      show(
        title ?? en["toast.title"],
        input ? toastSentences(input).join("\n") : message,
        duration,
        variant === "success" ? "success" : variant === "info" ? "default" : "error",
      );
    },
  });
  function show(title, description, duration, variant) {
    const handle = toast.Show({
      title,
      description,
      actions: [
        {
          label: "打开配额",
          run() {
            if (pending.has(dismiss) && route?.active()) ctx.GetService("Dialog").Open("quota");
          },
        },
      ],
      duration: duration / 1e3,
      variant,
    });
    const dismiss = () => {
      pending.delete(dismiss);
      clearTimeout(timer);
      handle.Dismiss();
    };
    const timer = setTimeout(dismiss, duration);
    pending.add(dismiss);
  }
  return {
    test(description, seconds) {
      show(en["toast.title"], description, seconds * 1e3, "default");
    },
    notices(value) {
      if (!route) return;
      route.folder.latest = value;
      if (!value.resetNotices.length) return;
      const queued = {
        ...value,
        noticeFolder: route.folder,
      };
      toasts.showResetNotices(queued);
    },
    watch(scope, quota, listen, active, preview) {
      route = {
        folder: {
          server: targetServer(scope.server),
          directory: scope.directory,
        },
        scope,
        quota,
        active,
        preview,
      };
      const { directory } = scope;
      const stop = listenForTurns(
        (type, handler) =>
          listen(type, scope, (data) => {
            if (active())
              handler({
                data,
                location: { directory },
              });
          }),
        {
          afterTurn: (trigger, id) => {
            toasts.afterTurn(trigger, id);
          },
          stepEnded: (id) => {
            quota.refresh(directory, id, "turn");
          },
        },
      );
      return () => {
        route = void 0;
        stop();
        for (const release of waiting) release();
        waiting.clear();
      };
    },
    clearActive() {
      toasts.cancel();
      for (const dismiss of pending) dismiss();
      pending.clear();
    },
  };
}
var init_default = require("@opencode/plugin").defineWindow((ctx) => {
  const server = ctx.GetService("Server");
  const sessions = ctx.GetService("Sessions");
  const servers = ctx.GetService("Servers");
  const layout = ctx.GetService("Layout");
  const side = createSideWidth(ctx.id, layout);
  const theme = ctx.GetService("Theme");
  const dialog = ctx.GetService("Dialog");
  const listen = localEvents(server);
  const toasts = createWindowToasts(ctx);
  let windowState = { state: "offline" };
  function routeKey(session) {
    if (session)
      return JSON.stringify([targetServer(session.serverId), session.directory, session.id]);
    const server = targetServer(servers.Current());
    const composerDirectory = ctx.GetService("Composer")?.Directory() || void 0;
    return JSON.stringify(["home", server, composerDirectory ?? null]);
  }
  let version = 0;
  const contributions = [];
  function invalidate() {
    version++;
    for (const item of contributions) item.Refresh();
  }
  const dialogEditors = createEditors(ctx, invalidate);
  const settingsEditors = createEditors(ctx, invalidate);
  function current(props) {
    if (windowState.state !== "watching" && windowState.state !== "unavailable") return;
    const session = sessions.Routed();
    if (routeKey(session) !== windowState.key) return;
    if (props) {
      if (props.server !== void 0 && targetServer(props.server) !== windowState.server) return;
      if ((props.sessionId || void 0) !== session?.id) return;
      if (session && props.directory && props.directory !== session.directory) return;
    }
    return windowState.read();
  }
  function connect() {
    if (windowState.state === "disposed") return;
    const session = sessions.Routed();
    const key = routeKey(session);
    const previous =
      windowState.state === "watching" || windowState.state === "unavailable"
        ? windowState.read()
        : void 0;
    const previousTab = previous && dialog.IsOpen("quota") ? previous.dialog.tab() : "limits";
    if (windowState.state === "watching") windowState.stop();
    const serverKey = targetServer(session ? session.serverId : servers.Current());
    let scope = { server: serverKey };
    if (session && session.directory)
      scope = {
        server: serverKey,
        directory: session.directory,
        sessionID: session.id,
      };
    else if (!session) {
      const directory =
        serverKey === "local" &&
        previous?.server === "local" &&
        (previous.sessionID !== void 0 || previous.key === key)
          ? previous.directory
          : ctx.GetService("Composer")?.Directory();
      if (directory)
        scope = {
          server: serverKey,
          directory,
        };
    }
    const { directory, sessionID } = scope;
    const initial =
      !session &&
      directory &&
      targetServer(previous?.server) === serverKey &&
      previous?.directory === directory
        ? previous.snapshot
        : void 0;
    let pending = initial && {
      ...initial,
      sessionID: void 0,
      sessionTokens: void 0,
      currentModelProviderIds: void 0,
      currentModelRowPrefixes: void 0,
    };
    let offline = false;
    const active = () => windowState === watch && routeKey(sessions.Routed()) === key;
    const client = localClient(server, listen, scope);
    const quota = createGuiQuota(
      createHostSignalFactory(() => {
        if (active()) invalidate();
      }),
      {
        client: () => client,
        directory: () => directory,
        onSnapshot(snapshot) {
          if (!active()) return;
          pending = void 0;
          if (snapshot.settings) preferences.receive(snapshot.settings);
          if (sessionID && !sessions.Routed()?.parentId) toasts.notices(snapshot);
          syncScroll(surfaceSettings(snapshot, preferences.preview()).statusLine.autoScrollSeconds);
        },
      },
    );
    const preferences = createSettingsPageState(
      quota,
      () => {
        if (preferences.draft()?.saved())
          syncScroll(Number(preferences.preview()?.["statusLine.autoScrollSeconds"]) || 0);
        invalidate();
      },
      active,
      sessionID,
    );
    const quotaDialog = createDialog(quota, scope, dialogEditors, active, invalidate);
    const stopTurns = toasts.watch(scope, quota, listen, active, preferences.preview);
    let scroll;
    let page = 0;
    let nextPage = 0;
    function syncScroll(seconds) {
      if (seconds === (scroll?.seconds ?? 0)) return;
      if (scroll) clearInterval(scroll.timer);
      scroll =
        seconds > 0
          ? {
              seconds,
              timer: setInterval(() => move(nextPage), seconds * 1e3),
            }
          : void 0;
    }
    function move(to) {
      if (!active() || page === to) return;
      page = to;
      invalidate();
    }
    let activity = "idle";
    async function refresh() {
      if (!active() || activity === "refreshing") return;
      if (offline) {
        connect();
        return;
      }
      activity = "refreshing";
      invalidate();
      try {
        await quota.refresh(directory, sessionID);
      } finally {
        activity = "idle";
        if (active()) invalidate();
      }
    }
    function read() {
      const snapshot = offline ? void 0 : (quota.snapshot(directory, sessionID) ?? pending);
      const failure = offline ? void 0 : quota.failure(directory);
      const common = {
        ...scope,
        key,
        preferences,
        dialog: quotaDialog,
        settings: surfaceSettings(snapshot, preferences.preview()),
        testToast(description, seconds) {
          if (active() && !offline) toasts.test(description, seconds);
        },
        page,
        move,
        refresh,
        activity,
        version: JSON.stringify([key, version, theme.Current().id]),
        open(tab) {
          if (!active()) return;
          quotaDialog.ask(tab === "cost" || tab === "tokens" ? tab : "limits");
          dialog.Open("quota");
        },
        paged(next) {
          nextPage = next;
        },
      };
      if (offline)
        return {
          ...common,
          state: "error",
          snapshot,
          message: en["window.offline"],
        };
      if (failure)
        return {
          ...common,
          state: "error",
          snapshot,
          message:
            failure.kind === "unavailable"
              ? en["window.unavailable"]
              : en["window.error"].replace("{{message}}", failure.message),
        };
      if (snapshot)
        return {
          ...common,
          state: "ready",
          snapshot,
        };
      return {
        ...common,
        state: "loading",
        message: en["window.loading"],
      };
    }
    let stopped = false;
    const watch = {
      state: "watching",
      key,
      server: serverKey,
      read,
      offline() {
        offline = true;
      },
      stop() {
        if (stopped) return;
        stopped = true;
        side.cancel();
        unwatch();
        stopTurns();
        toasts.clearActive();
        dialogEditors.detach();
        settingsEditors.detach();
        if (scroll) clearInterval(scroll.timer);
      },
    };
    windowState = watch;
    const unwatch = quota.watch(directory, sessionID);
    if (previousTab !== "limits") quotaDialog.ask(previousTab);
    invalidate();
  }
  function route() {
    if (windowState.state !== "watching" && windowState.state !== "unavailable") return;
    if (windowState.key !== routeKey(sessions.Routed())) connect();
  }
  const connections = [
    sessions.RoutedChanged.Connect(route),
    sessions.Changed.Connect(route),
    ...(servers.Changed ? [servers.Changed.Connect(route)] : []),
    server.Connected.Connect((online) => {
      if (windowState.state === "disposed") return;
      const session = sessions.Routed();
      const target = targetServer(session ? session.serverId : servers.Current());
      if (online) {
        connect();
        return;
      }
      if (windowState.state !== "watching" && windowState.state !== "unavailable") return;
      if (windowState.key !== routeKey(session) || windowState.server !== target) return;
      if (windowState.state === "watching") windowState.stop();
      if (target === "local") {
        windowState = { state: "offline" };
        invalidate();
        return;
      }
      windowState.offline();
      windowState.state = "unavailable";
      invalidate();
    }),
    ctx.Disposing.Connect(() => {
      const previous = windowState;
      windowState = { state: "disposed" };
      if (previous.state === "watching") previous.stop();
      dialogEditors.dispose();
      settingsEditors.dispose();
      for (const connection of connections) connection.Disconnect();
      if (dialog.IsOpen("quota")) dialog.Close();
      for (const item of contributions) item.Withdraw();
    }),
  ];
  connect();
  const desktop = {
    ctx,
    layout,
    current,
  };
  contributions.push(...addSurfaces(desktop, side), registerSettings(desktop, settingsEditors));
});
module.exports = init_default;
