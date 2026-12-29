import {
  type ServerSettingsRpc,
  type SettingsShape,
  type SettingsDraft,
} from "../client/settings-draft.js";
export * from "../client/settings-draft.js";
export declare function createSettingsDraft(
  rpc: ServerSettingsRpc,
  initialShape: SettingsShape,
): SettingsDraft;
