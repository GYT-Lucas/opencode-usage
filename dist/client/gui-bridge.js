/**
 * The GUI window's quota data: the quota snapshot through the shared quota client
 * (`quota-client.ts`: newest snapshot wins, `changed` events, a poll every minute, watched
 * sessions every second), a manual
 * check of the providers, and the usage report, settings, setup check and notices the TUI's quota
 * window reads, and its settings saves. The window gets this data over the quota RPC
 * (`../rpc.ts`) from the active server.
 *
 * A call names the folder of the session on screen or the selected Home folder; when no folder is
 * selected, it names none and the server uses its own folder.
 *
 * Each folder has its own quota client, so one folder's snapshots and events never show in
 * another. A folder's client runs (polls, listens to events) only while something watches that
 * folder; when the last watcher stops, answers to its calls still on their way are dropped. While
 * it runs, it checks every few seconds whether the server's client was replaced (the server
 * restarted) and then starts again on the new one.
 *
 * A folder nothing watches is forgotten once the current update ends, so a surface that moves to
 * another session of the same folder (its old watch stops, its new one starts) keeps the folder's
 * snapshot. Reads follow the folders: a read of a folder that is added or forgotten runs again.
 */
import { QuotaRpc } from "../rpc.js";
import { createQuotaClient, quotaCallOptions, rpcErrorMessage } from "./quota-client.js";
const CLIENT_CHECK_MS = 5_000;
function failureOf(error) {
  // OpenCode answers rpc.unavailable when no server plugin registered the quota RPC.
  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "rpc.unavailable") return { kind: "unavailable" };
  }
  return { kind: "error", message: rpcErrorMessage(error) };
}
export function createGuiQuota(createSignal, host) {
  /** By folder ("" for none). */
  const folders = new Map();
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
      ? { location: { directory }, data: {}, locationOptional: true }
      : { data: {}, locationOptional: true };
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
      // Events name the folder they are about; without one, the folder the server uses is
      // unknown here, so that folder gets its updates from the poll alone.
      acceptsEventFrom: (location) => directory !== undefined && location?.directory === directory,
    };
    const [failure, setFailure] = createSignal(undefined);
    const folder = {
      quota: createQuotaClient(
        createSignal,
        clientHost,
        (snapshot) => {
          setFailure(undefined);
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
    void Promise.resolve().then(() => {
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
    folder.stop = undefined;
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
        // A folder nothing watches is forgotten; watching it again asks the server afresh.
        forgetLater(key, folder);
      };
    },
    async refresh(directory, sessionID, reason = "manual") {
      await folderFor(directory).quota.refresh(reason, sessionID);
    },
    usage: async (query, directory) =>
      (await call((options) => rpc().usage(query, options), hostFor(directory))).report,
    sessionStats: async (sessionID, directory) =>
      (await call((options) => rpc().sessionStats({ sessionID }, options), hostFor(directory)))
        .stats,
    downloadPrices: () => call((options) => rpc().downloadPrices({}, options)),
    settings: () => call((options) => rpc().settings({}, options)),
    saveSettings: (input) => call((options) => rpc().saveSettings(input, options)),
    settingsSchema: () => call((options) => rpc().settingsSchema({}, options)),
    status: async (sessionID) =>
      (await call((options) => rpc().status(sessionID ? { sessionID } : {}, options))).text,
    notices: async () => (await call((options) => rpc().noticeList({}, options))).notices,
  };
}
//# sourceMappingURL=gui-bridge.js.map
