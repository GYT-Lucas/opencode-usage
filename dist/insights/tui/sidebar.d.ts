/** @jsxImportSource @opentui/solid */
import type { Context } from "@opencode/plugin/tui/context";
import type { QuotaFetch } from "../shared/lib/quota.js";
/**
 * Sidebar history: the session's accumulated usage, then the last finished
 * turns — when and through which provider, the model when it changed, and the
 * prompt volumes. The lines are formatted by the server's RPC from the same
 * database the panel uses; the sidebar only renders them.
 */
export type TurnsSidebarDeps = {
  /** Bumped by the TUI when a step or an execution ends. */
  refresh: () => number;
  /** How many turns to show, read reactively so a settings edit applies. */
  limit: () => number;
  /** Column budget of the sidebar, shared with the summary. */
  budget?: number | undefined;
};
export declare function TurnsSidebar(props: {
  readonly sessionID: string;
  readonly ctx: Context;
  readonly deps: TurnsSidebarDeps;
  /** Live Go allowance; omitted when the shared allowance setting is off. */
  readonly quota?: (() => QuotaFetch | undefined) | undefined;
  /** Full subscription label. */
  readonly quotaName?: string | undefined;
}): any;
