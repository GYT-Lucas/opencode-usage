/** The snapshot's display settings, with the Settings page's unsaved changes on top. */
import type { QuotaSnapshot } from "../core/types.js";
import { type SurfaceSettings } from "../settings/display.js";
export declare function surfaceSettings(
  snapshot: QuotaSnapshot | undefined,
  preview?: Readonly<Record<string, unknown>>,
): SurfaceSettings;
