import type { OpenCodeClient } from "@opencode/client";
import { type UsageSettingsEnvelope, type UsageSettingsPatch } from "../shared/lib/settings.js";
import type { UsageLocation } from "./rpc-client.js";
/**
 * The settings plumbing shared by the TUI and the desktop app: connect to the
 * server's event stream, refresh on demand, send a partial update, reset, and
 * stop. The two surfaces differ only in when they call these methods and how
 * they show errors.
 */
export type SettingsSync = {
  connect(): void;
  refresh(force?: boolean): Promise<void>;
  update(patch: UsageSettingsPatch): Promise<void>;
  reset(): Promise<void>;
  stop(): void;
};
export type SettingsSyncOptions = {
  /** Read the client where it is used: it changes after a server restart. */
  readonly client: () => OpenCodeClient;
  /** Read the active location: TUI RPCs are location-scoped. */
  readonly location?: () => UsageLocation | undefined;
  readonly set: (next: UsageSettingsEnvelope) => void;
  /** Skip an incoming value while the caller has a local edit pending. */
  readonly canApply?: (next: UsageSettingsEnvelope) => boolean;
  /** Replace the default event acceptance check. Return false to ignore. */
  readonly acceptEvent?: (next: UsageSettingsEnvelope) => boolean;
  /** Load failures: fetch or event subscription. */
  readonly onLoadError?: (message: string) => void;
  /** Save and reset failures. */
  readonly onSaveError?: (message: string) => void;
};
export declare function createSettingsSync(options: SettingsSyncOptions): SettingsSync;
