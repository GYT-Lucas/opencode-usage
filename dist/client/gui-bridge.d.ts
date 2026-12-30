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
import type { SessionStats } from "../core/session-stats.js";
import type { QuotaSnapshot } from "../core/types.js";
import type { UsageQuery, UsageReport } from "../core/usage.js";
import type { SignalFactory } from "../lib/signal.js";
import {
  type Notice,
  type QuotaRpcDownloadPricesOutput,
  QuotaRpc,
  type QuotaRpcRefreshReason,
  type QuotaRpcSaveSettingsInput,
  type QuotaRpcSaveSettingsOutput,
  type QuotaRpcSettingsSchemaOutput,
} from "../rpc.js";
import type { ClientSettings } from "../settings/index.js";
import { type QuotaRpcClient } from "./quota-client.js";
type ServerClient = {
  rpc: (definition: typeof QuotaRpc) => QuotaRpcClient;
};
export type GuiQuotaHost = {
  /** Read the active server's client on every call in case the server restarted. */
  client(): ServerClient;
  /** The active session or Home folder, if selected. Settings can retain the local session folder. */
  directory(): string | undefined;
  /**
   * Called with every snapshot any folder's client takes, and its folder (none: the server's
   * own), so toasts can announce reset notices.
   */
  onSnapshot?(snapshot: QuotaSnapshot, directory: string | undefined): void;
};
/** Why a folder has no snapshot: no quota RPC on the server, or a failed call. */
export type GuiQuotaFailure =
  | {
      kind: "unavailable";
    }
  | {
      kind: "error";
      message: string;
    };
export type GuiQuota = {
  /**
   * The folder's latest snapshot (none: the server's own folder), with what it says about
   * `sessionID` (its tokens, the providers serving its model) once a watch of it loaded that;
   * undefined before its first answer.
   */
  snapshot(directory: string | undefined, sessionID?: string): QuotaSnapshot | undefined;
  /** Why the folder's last snapshot or refresh call failed; undefined once a snapshot arrives. */
  failure(directory: string | undefined): GuiQuotaFailure | undefined;
  /**
   * A surface shows the folder, and `sessionID` in it: load its snapshot now and keep it current
   * until the returned stop.
   */
  watch(directory: string | undefined, sessionID?: string): () => void;
  /**
   * Asks the server to check the folder's providers now ("manual"), or when due ("turn", after a
   * turn); resolves once the new snapshot is in. A failed check shows in `failure`; answers after
   * the last watcher stopped, and failures from the client of a server since restarted, are
   * dropped.
   */
  refresh(
    directory: string | undefined,
    sessionID?: string,
    reason?: QuotaRpcRefreshReason,
  ): Promise<void>;
  /** Tokens and cost from OpenCode's history for one range, in a folder (none: the server's own). */
  usage(query: UsageQuery, directory: string | undefined): Promise<UsageReport>;
  /** One session's prompts, steps, times, TTFT, TPS and tokens; `null` without readable rows. */
  sessionStats(sessionID: string, directory: string | undefined): Promise<SessionStats | null>;
  settings(): Promise<ClientSettings>;
  /** A patch of settings.jsonc, through the server's settings code; see `QuotaRpc`. */
  saveSettings(input: QuotaRpcSaveSettingsInput): Promise<QuotaRpcSaveSettingsOutput>;
  /** Every setting's rule, and where settings.jsonc is. */
  settingsSchema(): Promise<QuotaRpcSettingsSchemaOutput>;
  /** The /quota_status report as text, with the session's model when it names one. */
  status(sessionID?: string): Promise<string>;
  /** The active maintainer notices. */
  notices(): Promise<Notice[]>;
  downloadPrices(): Promise<QuotaRpcDownloadPricesOutput>;
};
export declare function createGuiQuota(createSignal: SignalFactory, host: GuiQuotaHost): GuiQuota;
export {};
