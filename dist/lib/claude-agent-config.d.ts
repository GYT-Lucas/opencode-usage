/**
 * Claude Agent `settings.configDir` resolution and display labels, matching OpenCode 2's
 * `claude-agent` config handling (`query-options.ts` `configDirs` and `withoutDefaultFolder`).
 */
/** Claude Code's default config folder (`~/.claude`), normalized to NFC. */
export declare function defaultClaudeConfigDir(): string;
/** Reads `CLAUDE_CONFIG_DIR` from `env`, matching case-insensitively on Windows. */
export declare function readEnvClaudeConfigDir(
  env?: NodeJS.ProcessEnv,
  platform?: NodeJS.Platform,
): string | undefined;
/** Whether `dir` resolves to Claude Code's default `~/.claude` folder. */
export declare function isDefaultClaudeConfigDir(dir: string, platform?: NodeJS.Platform): boolean;
/**
 * The Claude config folders OpenCode's Claude Agent uses for `directory`: the provider's
 * `settings.configDir` (else Claude's default) plus every enabled model's own `settings.configDir`.
 *
 * Within each config file, native `providers` overrides legacy `provider`. Higher-priority files
 * override or clear (`null` or `[]`) provider-level and per-model `configDir`.
 *
 * `undefined` stands for Claude's default folder (matching OpenCode's `withoutDefaultFolder()`
 * when `CLAUDE_CONFIG_DIR` is unset).
 */
export declare function claudeAgentConfigDirs(
  directory: string,
): Promise<Array<string | undefined>>;
/**
 * Clean, collision-safe labels for multiple Claude Agent config folders:
 * - default `~/.claude` folder -> `"default"`
 * - other folders -> basename without leading dots (e.g. `~/.claude-2` -> `"claude-2"`)
 * - colliding folders -> add parent folder names until unique (e.g. `work/claude`, `personal/claude`)
 */
export declare function claudeAgentFolderLabels(dirs: ReadonlyArray<string | undefined>): string[];
