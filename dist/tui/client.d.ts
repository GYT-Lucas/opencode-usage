import { type ClientHost, type QuotaClient } from "../client/quota-client.js";
import type { QuotaSnapshot } from "../core/types.js";
export * from "../client/quota-client.js";
export declare function createQuotaClient(
  host: ClientHost,
  onSnapshot?: (snapshot: QuotaSnapshot) => void,
  onFailure?: (error: unknown) => void,
): QuotaClient;
