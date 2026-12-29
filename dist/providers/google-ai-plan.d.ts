/**
 * Google AI Plan (Google AI Ultra / Pro): the pooled monthly allowance of each OpenCode
 * `google-ai-plan` OAuth sign-in (`GET https://generativelanguage.googleapis.com/v1alpha:getUsagePerUserQuota`).
 * A sign-in OpenCode could not return shows as its own error. OpenCode alone refreshes the OAuth tokens.
 */
import type { QuotaProvider } from "../lib/entries.js";
export declare const googleAiPlanProvider: QuotaProvider;
