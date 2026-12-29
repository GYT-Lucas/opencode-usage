export type DebugLevel = "debug" | "warn" | "error";
/**
 * The per-user state directory. The `opencode` tree is shared with the host and
 * every other plugin, so the plugin keeps its own directory.
 *
 * - Windows: `%LOCALAPPDATA%\opencode\usage-insights\debug.log`
 * - macOS: `~/Library/Application Support/opencode/usage-insights/debug.log`
 * - Linux/other: `$XDG_STATE_HOME/opencode/usage-insights/debug.log`,
 *   falling back to `~/.local/state/opencode/usage-insights/debug.log`
 */
export declare function debugPath(
  env?: Record<string, string | undefined>,
  platform?: string,
): string;
/** Append one line to the plugin log. Failures are deliberately silent. */
export declare function writeDebug(level: DebugLevel, message: string, details?: string): void;
/** Size of the active debug log, or 0 when it does not exist yet. */
export declare function debugSize(): number;
export declare function clearDebug(): void;
