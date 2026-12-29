/**
 * What every surface knows about each built-in provider, in display order: its names, the
 * OpenCode ids that count as it, its row keys and where its API key lives. No fetch code, so
 * the TUI may import it. The provider itself is `src/providers/<vendor>.ts`, bound to its id in
 * `src/providers/registry.ts`; the compiler checks that every id here has one.
 */

import type { ApiKeyLoginSpec } from "./api-key-resolver.js";

export interface QuotaProviderRegistrationSourceEntry {
  id: string;
  label: string;
  labelAliases?: readonly string[];
  runtimeIds: readonly string[];
  synonyms: readonly string[];
  liveLocalUsage?: true;
  /** Brand words at the start of its account names ("Claude Work" → "Work"). Default: its label. */
  groupBrands?: readonly string[];
  /**
   * The v6 row keys it may emit (`${id}.${key}` is the row id that hide, rename and order
   * settings use). `*` stands for one segment taken from provider data, such as a model, a
   * window family or a currency. Changing a key breaks users' settings.
   */
  rowKeys: readonly string[];
  /**
   * Where its API key may live (see `API_KEY_VENDORS`). `displayName` defaults to its label,
   * `authKeys` to its `providerKeys`.
   */
  apiKey?: Omit<ApiKeyLoginSpec, "displayName" | "authKeys"> &
    Partial<Pick<ApiKeyLoginSpec, "displayName" | "authKeys">>;
}

export const QUOTA_PROVIDER_REGISTRATION_SOURCE = [
  {
    id: "zai",
    label: "Z.ai",
    runtimeIds: ["zai", "glm", "zai-coding-plan"],
    synonyms: [],
    rowKeys: ["five_hour", "weekly", "mcp"],
    apiKey: {
      envVars: ["ZAI_API_KEY", "ZAI_CODING_PLAN_API_KEY"],
      providerKeys: ["zai", "zai-coding-plan", "glm"],
      authKeys: ["zai-coding-plan"],
    },
  },
  {
    id: "zhipu",
    label: "Zhipu",
    runtimeIds: ["zhipu", "glm-coding-plan", "zhipu-coding-plan", "zhipuai-coding-plan"],
    synonyms: ["glm-coding-plan", "zhipu-coding-plan", "zhipuai-coding-plan"],
    rowKeys: ["five_hour", "weekly", "mcp"],
    apiKey: {
      envVars: ["ZHIPU_API_KEY", "ZHIPU_CODING_PLAN_API_KEY"],
      providerKeys: ["zhipu", "zhipu-coding-plan", "zhipuai-coding-plan", "glm-coding-plan"],
      authKeys: ["zhipu-coding-plan", "zhipuai-coding-plan"],
    },
  },
  {
    id: "minimax-coding-plan",
    label: "MiniMax Token Plan",
    runtimeIds: ["minimax-coding-plan", "minimax"],
    synonyms: ["minimax"],
    rowKeys: ["five_hour", "weekly"],
    apiKey: {
      displayName: "MiniMax",
      envVars: ["MINIMAX_CODING_PLAN_API_KEY", "MINIMAX_API_KEY"],
      providerKeys: ["minimax-coding-plan", "minimax"],
      authKeys: ["minimax-coding-plan"],
    },
  },
  {
    id: "minimax-china-coding-plan",
    label: "MiniMax Token Plan (CN)",
    labelAliases: ["minimax-cn-coding-plan"],
    runtimeIds: [
      "minimax-china-coding-plan",
      "minimax-cn-coding-plan",
      "minimax-cn",
      "minimax-china",
    ],
    synonyms: ["minimax-cn", "minimax-china", "minimax-cn-coding-plan"],
    groupBrands: ["MiniMax Token Plan (CN)", "MiniMax Token Plan"],
    rowKeys: ["five_hour", "weekly"],
    apiKey: {
      displayName: "MiniMax",
      envVars: ["MINIMAX_CHINA_CODING_PLAN_API_KEY"],
      providerKeys: [
        "minimax-china-coding-plan",
        "minimax-cn-coding-plan",
        "minimax-cn",
        "minimax-china",
      ],
      authKeys: ["minimax-china-coding-plan", "minimax-cn-coding-plan"],
    },
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    runtimeIds: ["deepseek"],
    synonyms: ["deep-seek"],
    rowKeys: ["total_balance.*", "granted_balance.*", "topped_up_balance.*", "available"],
    apiKey: {
      envVars: ["DEEPSEEK_API_KEY"],
      providerKeys: ["deepseek"],
      skipBrokenLogins: true,
    },
  },
  {
    id: "opencode-go",
    label: "OpenCode Go",
    runtimeIds: ["opencode-go"],
    synonyms: ["opencode-go-subscription"],
    rowKeys: ["five_hour", "weekly", "monthly"],
    // `opencode-go` is what `opencode auth login opencode-go` writes; `opencode` stays as a
    // fallback alias for older manual setups. Key logins only: the active `opencode` login is
    // usually the OpenCode Console sign-in, and resolving it could refresh its token for nothing.
    apiKey: {
      envVars: ["OPENCODE_API_KEY"],
      providerKeys: ["opencode-go", "opencode"],
      keyLoginsOnly: true,
      unsupportedTypeError: "OpenCode Go auth entry has unsupported type",
    },
  },
  {
    id: "opencode",
    label: "OpenCode Zen",
    runtimeIds: ["opencode", "opencode-zen"],
    synonyms: ["opencode-zen"],
    rowKeys: ["monthly", "balance", "auto_reload"],
  },
  {
    id: "quota-providers",
    label: "Custom providers",
    runtimeIds: [],
    synonyms: [],
    rowKeys: ["custom.*.*"],
  },
] as const satisfies readonly QuotaProviderRegistrationSourceEntry[];

export type CanonicalQuotaProviderId = (typeof QUOTA_PROVIDER_REGISTRATION_SOURCE)[number]["id"];
