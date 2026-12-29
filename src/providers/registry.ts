/**
 * Each provider in `provider-registration.ts` order (the display order), bound to its id.
 * A provider's facts live there; its fetch and cache policy in `src/providers/<vendor>.ts`.
 */

import type { QuotaProvider } from "../lib/entries.js";
import {
  type CanonicalQuotaProviderId,
  QUOTA_PROVIDER_REGISTRATION_SOURCE,
} from "../lib/provider-registration.js";
import { deepseekProvider } from "./deepseek.js";
import { zaiProvider, zhipuProvider } from "./glm-coding-plan.js";
import {
  minimaxChinaCodingPlanProvider,
  minimaxCodingPlanProvider,
} from "./minimax-coding-plan.js";
import { opencodeGoProvider } from "./opencode-go.js";
import { opencodeZenProvider } from "./opencode-zen.js";
import { quotaProvidersProvider } from "./quota-providers.js";

const PROVIDERS_BY_ID = {
  zai: zaiProvider,
  zhipu: zhipuProvider,
  "minimax-coding-plan": minimaxCodingPlanProvider,
  "minimax-china-coding-plan": minimaxChinaCodingPlanProvider,
  deepseek: deepseekProvider,
  "opencode-go": opencodeGoProvider,
  opencode: opencodeZenProvider,
  "quota-providers": quotaProvidersProvider,
} satisfies Record<CanonicalQuotaProviderId, QuotaProvider>;

export function getProviders(): QuotaProvider[] {
  return QUOTA_PROVIDER_REGISTRATION_SOURCE.map(({ id }) => {
    const provider = PROVIDERS_BY_ID[id];
    if (provider.id !== id) {
      throw new Error(
        `Quota provider registration mismatch: expected ${id}, received ${provider.id}`,
      );
    }
    return provider;
  });
}
