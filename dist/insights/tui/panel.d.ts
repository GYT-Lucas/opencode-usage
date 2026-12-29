import type { Context, PanelInput } from "@opencode/plugin/tui/context";
import { type PanelSettings, type PanelView } from "../shared/lib/panel-data.js";
import { type QuotaResource } from "../shared/lib/quota.js";
/**
 * The `/usage-insights` panel. One read-only view over the stats database at a time,
 * driven entirely from the keyboard: a cursor over the selectable lines,
 * Enter drills into the row under it, and the views, range, sort, bucket and
 * filters are part of the state the host persists between openings.
 *
 * The panel owns input while it is open, so every key lives in the layer this
 * component registers — the prompt is not involved.
 */
export type PanelDeps = {
  /** Bumped by the TUI when a step or an execution ends, so views re-read. */
  refresh?: (() => number) | undefined;
  /**
   * Ask the TUI to rebuild every read view after a maintenance write. The
   * panel has its own tick; the sidebar observes the TUI's shared signal.
   */
  bump?: (() => void) | undefined;
};
export declare function Panel(props: {
  readonly input: PanelInput;
  readonly ctx: Context;
  readonly deps: PanelDeps;
  readonly settings: PanelSettings;
  readonly update: (mutation: (draft: PanelSettings) => void) => void;
  readonly maintenance?: boolean | undefined;
  /** The views this client offers (`go` is omitted when quota is off). */
  readonly views: readonly PanelView[];
  /** Live OpenCode Go allowance, shared with the sidebar. */
  readonly quota: QuotaResource;
  /** Full subscription label shown above the meters. */
  readonly quotaName: string;
}): any;
