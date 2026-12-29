import type { OpenCodeClient } from "@opencode/client";
import { type QuotaFetch } from "../shared/lib/quota.js";
export { normalizeQuota } from "../shared/lib/quota.js";
export type { QuotaLocation } from "../shared/lib/quota.js";
export declare function fetchGoQuota(
  client: OpenCodeClient,
  location?:
    | {
        directory?: string | undefined;
      }
    | undefined,
  signal?: AbortSignal | undefined,
): Promise<QuotaFetch>;
