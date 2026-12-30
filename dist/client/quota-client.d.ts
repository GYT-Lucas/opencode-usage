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
import type { QuotaSnapshot } from "../core/types.js";
import type { SignalFactory } from "../lib/signal.js";
import { QuotaRpc, type QuotaRpcRefreshReason, type QuotaRpcSnapshotOutput } from "../rpc.js";
/** Without `location`, OpenCode runs the call in its server's own folder. */
export type QuotaRpcCallOptions = {
  location?: {
    directory: string;
  };
  signal: AbortSignal;
  cancelTimeout?: () => void;
};
type Methods = (typeof QuotaRpc)["methods"];
/** The type a method's schema carries for TypeScript (`schema<T>` in `rpc.ts`). */
type Carried<Schema> = Schema extends {
  "~standard": {
    types?: infer Types;
  };
}
  ? NonNullable<Types> extends {
      output: infer T;
    }
    ? T
    : never
  : never;
/** The quota RPC as OpenCode's TUI client offers it: every method of `QuotaRpc`, and its event. */
export type QuotaRpcClient = {
  [Name in keyof Methods]: (
    input: Carried<Methods[Name]["input"]>,
    options: QuotaRpcCallOptions,
  ) => Promise<Carried<Methods[Name]["output"]>>;
} & {
  events: {
    on(
      name: "changed",
      handler: (event: {
        location?: {
          directory: string;
        };
        data: QuotaRpcSnapshotOutput;
      }) => void,
      options?: {
        signal?: AbortSignal;
      },
    ): () => void;
  };
};
/**
 * Where a quota RPC call goes: the TUI's folder. A GUI window (`../gui/`) has a folder only while
 * it shows a session, so it sets `locationOptional`.
 */
export type RpcLocationHost = {
  location?: {
    directory: string;
  };
  data: {
    location?: {
      default: () => {
        directory: string;
      };
    };
  };
  /** True when a call without a folder goes to the server's own folder instead of failing. */
  locationOptional?: boolean;
};
/** What the client needs from the TUI context (or a GUI window). */
export type ClientHost = RpcLocationHost & {
  client: {
    rpc: (definition: typeof QuotaRpc) => QuotaRpcClient;
  };
  /**
   * When set, a `changed` event is applied only if this answers true for the folder it came from.
   * The TUI and a GUI window hear the events of every folder of their server, so each keeps its
   * folder's only.
   */
  acceptsEventFrom?: (
    location:
      | {
          directory: string;
        }
      | undefined,
  ) => boolean;
};
/**
 * The `acceptsEventFrom` of a TUI: only events from the folder its calls name, read when each
 * event arrives. An event that names no folder is dropped; the minute poll still updates.
 */
export declare function ownFolderEvents(host: RpcLocationHost): (
  location:
    | {
        directory: string;
      }
    | undefined,
) => boolean;
/**
 * Each call names the TUI's folder, so the server uses that folder's settings, and gives up
 * after a minute. The RPC client itself is made per call, never during setup.
 */
export declare function quotaCallOptions(host: RpcLocationHost): QuotaRpcCallOptions;
export type QuotaClient = {
  /** The current folder's latest snapshot with what is known about `sessionID`; undefined before its first answer. */
  snapshot(sessionID?: string): QuotaSnapshot | undefined;
  /** The Home notice line ("" when there is none). */
  homeLine(): string;
  /** A surface shows `sessionID`: load its part now and on every poll until the returned stop. */
  watch(sessionID?: string): () => void;
  /** Loads the Home notice line now and on every poll until the returned stop. */
  watchHome(): () => void;
  /** Asks the server to refresh; answers the new snapshot, or undefined when the call failed. */
  refresh(reason: QuotaRpcRefreshReason, sessionID?: string): Promise<QuotaSnapshot | undefined>;
  /**
   * Starts the minute poll and allows the `changed` subscription, made with the first call;
   * the returned function stops both and drops the answers to calls made before it.
   */
  start(): () => void;
};
/** RPC calls reject with a plain `{ type, message }` object, not an Error. */
export declare function rpcErrorMessage(error: unknown): string;
/** The toast for a failed call: its reason, cleaned for the terminal. */
export declare function errorToast(
  error: unknown,
  title?: string,
): {
  readonly variant: "error";
  readonly title: string;
  readonly message: string;
};
/** True when OpenCode answered `rpc.unavailable` (no server plugin registered the quota RPC). */
export declare function isRpcUnavailable(error: unknown): boolean;
export declare function reportFailure(error: unknown): void;
/**
 * @param onSnapshot called with every snapshot the client takes (from any call or event), so
 *   toasts can announce new reset notices.
 * @param onFailure called when a `snapshot` or `refresh` call made since the last `start()`
 *   fails, so a GUI window can say why it shows nothing or an older snapshot. A call made
 *   through an earlier `host.client` (a server since restarted) reports nothing here.
 */
export declare function createQuotaClient(
  createSignal: SignalFactory,
  host: ClientHost,
  onSnapshot?: (snapshot: QuotaSnapshot) => void,
  onFailure?: (error: unknown) => void,
): QuotaClient;
export {};
