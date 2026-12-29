import { createSignal } from "solid-js";
import { createSettingsDraft as createCore } from "../client/settings-draft.js";
export * from "../client/settings-draft.js";
export function createSettingsDraft(rpc, initialShape) {
  return createCore(createSignal, rpc, initialShape);
}
//# sourceMappingURL=settings-draft.js.map
