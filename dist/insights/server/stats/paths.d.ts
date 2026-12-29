/**
 * SQLite database used when no path is configured: the per-user state
 * directory of the current OS, never a shared temp directory.
 *
 * The subdirectory is the plugin's package name, never a generic one: the
 * `opencode` tree is shared with OpenCode itself and with every other plugin,
 * so a `stats/` of our own would be a collision waiting to happen.
 *
 * - Windows: `%LOCALAPPDATA%\opencode\opencode-usage-insights\usage.db`
 * - macOS: `~/Library/Application Support/opencode/opencode-usage-insights/usage.db`
 * - Linux/other: `$XDG_STATE_HOME/opencode/opencode-usage-insights/usage.db`,
 *   falling back to `~/.local/state/opencode/opencode-usage-insights/usage.db`
 *
 * Pure by design so every OS can be asserted from any machine.
 */
export declare function defaultDbPath(
  env?: Record<string, string | undefined>,
  platform?: string,
): string;
/**
 * Expand a leading `~` (or `~/`), so a configured path reads the way every
 * shell does. Windows accepts the backslash form too.
 */
export declare function expandHome(path: string, home?: string): string;
/**
 * Resolve the effective database path: an explicit override first (used by
 * tests and the CLI), then the `OPENCODE_USAGE_INSIGHTS_DB` server policy, then
 * the per-OS state directory. A leading `~` is expanded in all three. The
 * server no longer reads a `db` option from `opencode.json(c)`.
 */
export declare function resolveDbPath(
  configured?: string | undefined,
  env?: Record<string, string | undefined>,
  platform?: string,
): string;
/**
 * A configured path must not be a directory, a device or a FIFO: SQLite would
 * fail obscurely, or write where nobody expects it. Symlinks to a regular file
 * are followed (`statSync`, not `lstat`) because moving the state directory to
 * another disk is a legitimate setup. A missing file is fine — the plugin
 * creates it.
 */
export declare function ensureRegularFile(path: string): void;
