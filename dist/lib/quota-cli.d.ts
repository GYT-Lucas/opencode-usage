import type path from "node:path";
export declare const SHELL_LAUNCHER_NAMES: Set<string>;
/** `path.win32.relative` compares without case, matching NTFS, so `C:\Project` and `c:\project`
 * refuse an executor alike. */
export declare function isPathInside(
  paths: path.PlatformPath,
  parent: string,
  candidate: string,
): boolean;
/** The folders whose PATH entries and executables are not trusted: the project folder quota is
 * computed for, as given and with its links resolved, since a junction or symlink can name it under
 * another path. The home folder is not a project, so it gives none. */
export declare function untrustedProjectFolders(
  paths: path.PlatformPath,
  cwd: string,
  home: string | undefined,
): Promise<string[]>;
export declare function isInsideProject(
  paths: path.PlatformPath,
  projectFolders: readonly string[],
  candidate: string,
): boolean;
export declare function listTrustedPathDirectories(
  paths: path.PlatformPath,
  pathEnv: string | undefined,
  projectFolders: readonly string[],
): string[];
export declare function isShellLauncherPath(paths: path.PlatformPath, file: string): boolean;
/** Returns a copy of `env` with every case variant of `key` replaced by `key=value`, so Windows
 * never passes duplicate keys that differ only in casing. */
export declare function envWithCaseInsensitiveOverride(
  env: NodeJS.ProcessEnv,
  key: string,
  value: string,
): NodeJS.ProcessEnv;
/** The child gets exactly one PATH: the filtered list. Windows reads environment names without case
 * and a parent can carry both `Path` and `PATH`, so every case variant is dropped first. */
export declare function envWithTrustedPath(
  env: NodeJS.ProcessEnv,
  trusted: readonly string[],
  paths: path.PlatformPath,
): NodeJS.ProcessEnv;
export type CliSpawnRequest = {
  file: string;
  args: readonly string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  stdoutLimitBytes: number;
  stderrLimitBytes: number;
  stdin: "ignore";
  shell: false;
  killGraceMs: number;
};
export type CliSpawnResult = {
  /** stdout held a whole document, so the exit code was never waited for. */
  complete?: true;
  code: number | null;
  stdout: Buffer;
  stderr: Buffer;
  timedOut: boolean;
  truncated: boolean;
  spawnErrorCode?: string;
};
/**
 * Run the CLI without a shell or a Windows console window, with stdin ignored and stdout/stderr
 * capped. A timeout or an overflow sends SIGTERM to the process group, then SIGKILL after
 * `killGraceMs`.
 */
export declare function runQuotaCli(
  request: CliSpawnRequest,
  finishOn: "json" | "exit",
): Promise<CliSpawnResult>;
