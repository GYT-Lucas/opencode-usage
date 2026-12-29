import { createSignal } from "solid-js";
import { createQuotaClient as createCore } from "../client/quota-client.js";
export * from "../client/quota-client.js";
export function createQuotaClient(host, onSnapshot, onFailure) {
  return createCore(createSignal, host, onSnapshot, onFailure);
}
//# sourceMappingURL=client.js.map
