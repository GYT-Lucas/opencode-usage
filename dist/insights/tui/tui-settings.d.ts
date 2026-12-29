import type { Context } from "@opencode/plugin/tui/context";
import {
  type ServerPolicy,
  type UsageSettings,
  type UsageSettingsPatch,
} from "../shared/lib/settings.js";
import { type DebugInfo } from "./debug-client.js";
/**
 * The TUI's settings editor. The TUI SDK has no plugin settings page, so the
 * editor is a command (`/insights-settings` or the command palette) that opens
 * the host's native select/prompt/confirm dialogs. Every change goes through
 * the shared settings RPC, so the Desktop and every other TUI follow it
 * immediately.
 */
export type SettingsDialogState = {
  readonly settings: () => UsageSettings;
  readonly policy: () => ServerPolicy;
  readonly error: () => string | undefined;
  refresh(): Promise<void>;
  update(patch: UsageSettingsPatch): Promise<void>;
  reset(): Promise<void>;
  readonly debugInfo: () => DebugInfo | undefined;
  clearDebug(): Promise<void>;
};
export declare function openUsageInsightsSettings(
  ctx: Context,
  state: SettingsDialogState,
): Promise<void>;
