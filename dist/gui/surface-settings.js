import { settingsFromValues } from "../settings/display.js";
export function surfaceSettings(snapshot, preview) {
  return settingsFromValues({ ...snapshot?.settings?.values, ...preview });
}
//# sourceMappingURL=surface-settings.js.map
