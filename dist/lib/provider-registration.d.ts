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
export declare const QUOTA_PROVIDER_REGISTRATION_SOURCE: readonly [
  {
    readonly id: "zai";
    readonly label: "Z.ai";
    readonly runtimeIds: readonly ["zai", "glm", "zai-coding-plan"];
    readonly synonyms: readonly [];
    readonly rowKeys: readonly ["five_hour", "weekly", "mcp"];
    readonly apiKey: {
      readonly envVars: readonly ["ZAI_API_KEY", "ZAI_CODING_PLAN_API_KEY"];
      readonly providerKeys: readonly ["zai", "zai-coding-plan", "glm"];
      readonly authKeys: readonly ["zai-coding-plan"];
    };
  },
  {
    readonly id: "zhipu";
    readonly label: "Zhipu";
    readonly runtimeIds: readonly [
      "zhipu",
      "glm-coding-plan",
      "zhipu-coding-plan",
      "zhipuai-coding-plan",
    ];
    readonly synonyms: readonly ["glm-coding-plan", "zhipu-coding-plan", "zhipuai-coding-plan"];
    readonly rowKeys: readonly ["five_hour", "weekly", "mcp"];
    readonly apiKey: {
      readonly envVars: readonly ["ZHIPU_API_KEY", "ZHIPU_CODING_PLAN_API_KEY"];
      readonly providerKeys: readonly [
        "zhipu",
        "zhipu-coding-plan",
        "zhipuai-coding-plan",
        "glm-coding-plan",
      ];
      readonly authKeys: readonly ["zhipu-coding-plan", "zhipuai-coding-plan"];
    };
  },
  {
    readonly id: "minimax-coding-plan";
    readonly label: "MiniMax Token Plan";
    readonly runtimeIds: readonly ["minimax-coding-plan", "minimax"];
    readonly synonyms: readonly ["minimax"];
    readonly rowKeys: readonly ["five_hour", "weekly"];
    readonly apiKey: {
      readonly displayName: "MiniMax";
      readonly envVars: readonly ["MINIMAX_CODING_PLAN_API_KEY", "MINIMAX_API_KEY"];
      readonly providerKeys: readonly ["minimax-coding-plan", "minimax"];
      readonly authKeys: readonly ["minimax-coding-plan"];
    };
  },
  {
    readonly id: "minimax-china-coding-plan";
    readonly label: "MiniMax Token Plan (CN)";
    readonly labelAliases: readonly ["minimax-cn-coding-plan"];
    readonly runtimeIds: readonly [
      "minimax-china-coding-plan",
      "minimax-cn-coding-plan",
      "minimax-cn",
      "minimax-china",
    ];
    readonly synonyms: readonly ["minimax-cn", "minimax-china", "minimax-cn-coding-plan"];
    readonly groupBrands: readonly ["MiniMax Token Plan (CN)", "MiniMax Token Plan"];
    readonly rowKeys: readonly ["five_hour", "weekly"];
    readonly apiKey: {
      readonly displayName: "MiniMax";
      readonly envVars: readonly ["MINIMAX_CHINA_CODING_PLAN_API_KEY"];
      readonly providerKeys: readonly [
        "minimax-china-coding-plan",
        "minimax-cn-coding-plan",
        "minimax-cn",
        "minimax-china",
      ];
      readonly authKeys: readonly ["minimax-china-coding-plan", "minimax-cn-coding-plan"];
    };
  },
  {
    readonly id: "deepseek";
    readonly label: "DeepSeek";
    readonly runtimeIds: readonly ["deepseek"];
    readonly synonyms: readonly ["deep-seek"];
    readonly rowKeys: readonly [
      "total_balance.*",
      "granted_balance.*",
      "topped_up_balance.*",
      "available",
    ];
    readonly apiKey: {
      readonly envVars: readonly ["DEEPSEEK_API_KEY"];
      readonly providerKeys: readonly ["deepseek"];
      readonly skipBrokenLogins: true;
    };
  },
  {
    readonly id: "opencode-go";
    readonly label: "OpenCode Go";
    readonly runtimeIds: readonly ["opencode-go"];
    readonly synonyms: readonly ["opencode-go-subscription"];
    readonly rowKeys: readonly ["five_hour", "weekly", "monthly"];
    readonly apiKey: {
      readonly envVars: readonly ["OPENCODE_API_KEY"];
      readonly providerKeys: readonly ["opencode-go", "opencode"];
      readonly keyLoginsOnly: true;
      readonly unsupportedTypeError: "OpenCode Go auth entry has unsupported type";
    };
  },
  {
    readonly id: "opencode";
    readonly label: "OpenCode Zen";
    readonly runtimeIds: readonly ["opencode", "opencode-zen"];
    readonly synonyms: readonly ["opencode-zen"];
    readonly rowKeys: readonly ["monthly", "balance", "auto_reload"];
  },
  {
    readonly id: "quota-providers";
    readonly label: "Custom providers";
    readonly runtimeIds: readonly [];
    readonly synonyms: readonly [];
    readonly rowKeys: readonly ["custom.*.*"];
  },
];
export type CanonicalQuotaProviderId = (typeof QUOTA_PROVIDER_REGISTRATION_SOURCE)[number]["id"];
