#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const USAGE = [
  "用法：",
  "  npx opencode-usage show [--provider <provider-id>] [--json] [--threshold <pct>]",
  "  npx opencode-usage status [--provider <provider-id>] [--json]",
  "  npx opencode-usage --help",
  "",
  "命令：",
  "  show    打印配额快速总览",
  "          --json               输出机器可读的 JSON（从缓存读取）",
  "          --threshold <pct>    配合 --json 使用：低于 <pct>% 时退出码为 1，数据不全或无法比较时为 2",
  "          --provider <id>      只显示指定服务商",
  "  status  打印配额状态诊断信息（数据与 /quota_status 相同）",
  "          --json               输出机器可读的 JSON",
  "          --provider <id>      只显示指定服务商",
].join("\n");
function printUsage() {
  console.log(USAGE);
}
function resolveCliPath(filePath) {
  try {
    return realpathSync.native(filePath);
  } catch {
    return resolve(filePath);
  }
}
export function cliShouldRunMain(
  argv1 = process.argv[1],
  modulePath = fileURLToPath(import.meta.url),
  resolvePath = resolveCliPath,
) {
  if (!argv1) {
    return false;
  }
  return resolvePath(modulePath) === resolvePath(argv1);
}
/**
 * `show` and `status` read OpenCode's database through node:sqlite, and Node prints
 * "ExperimentalWarning: SQLite is an experimental feature..." when it loads. Hide only
 * that warning; every other warning still prints. Call before node:sqlite loads.
 */
export function hideSqliteExperimentalWarning() {
  const emitWarning = process.emitWarning;
  process.emitWarning = (warning, ...rest) => {
    if (
      typeof warning === "string" &&
      rest[0] === "ExperimentalWarning" &&
      warning.startsWith("SQLite is an experimental feature")
    ) {
      return;
    }
    return emitWarning.call(process, warning, ...rest);
  };
}
export async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  if (!command) {
    printUsage();
    return 1;
  }
  if (command === "--help" || command === "-h" || command === "help") {
    printUsage();
    return 0;
  }
  if (command === "show") {
    const { runCliShowCommand } = await import("../lib/cli-show.js");
    return await runCliShowCommand({ argv: rest });
  }
  if (command === "status") {
    const { runCliStatusCommand } = await import("../lib/cli-show.js");
    return await runCliStatusCommand({ argv: rest });
  }
  printUsage();
  return 1;
}
if (cliShouldRunMain()) {
  hideSqliteExperimentalWarning();
  void main().then((code) => {
    process.exitCode = code;
  });
}
//# sourceMappingURL=opencode-usage.js.map
