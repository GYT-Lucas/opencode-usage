/**
 * `opencode-quota show` and `status`, and the frame every terminal report runs in: the settings (prices
 * included), the logins from OpenCode's database, and the providers OpenCode knows.
 */
import { resolve } from "node:path";
import type { ProviderSourceHost } from "../core/provider-source.js";
import { loadSettings } from "../settings/index.js";
import { offProviderId, PROVIDER_IDS } from "../settings/schema.js";
import { hasAnthropicCredentialsConfigured, readAnthropicLogins } from "./anthropic.js";
import { API_KEY_VENDORS, resolveApiKeyLogin } from "./api-key-resolver.js";
import { claudeAgentConfigDirs } from "./claude-agent-config.js";
import {
  buildCliShowJson,
  buildCliShowText,
  buildCliStatus,
  type CliReport,
} from "./cli-reports.js";
import { findGitWorktreeRoot } from "./config-file-utils.js";
import { externalProviderId } from "./external-sources.js";
import { AGY_FLAVOR } from "./google-agy.js";
import { hasGoogleQuotaRuntimeAvailable } from "./google-oauth-quota.js";
import { usePricingSettings } from "./modelsdev-pricing.js";
import { createSqliteCredentialSource } from "./opencode-auth-sqlite.js";
import { bindCredentialSource, readCredentialRows } from "./opencode-auth.js";
import { loadConfiguredProviderIdSources } from "./opencode-config-providers.js";
import { resolveOpenCodeConsoleAuth } from "./opencode-console-auth.js";
import { getCanonicalQuotaProviderId, getQuotaProviderRuntimeIds } from "./provider-metadata.js";

interface RunCliCommandOptions {
  argv?: string[];
  cwd?: string;
  stdout?: Pick<NodeJS.WriteStream, "write">;
  stderr?: Pick<NodeJS.WriteStream, "write">;
  /** The registered providers; `getProviders()` when absent. */
  providers?: ProviderSourceHost["providers"];
}

type CliCommand = "show" | "status";

type ParsedArgs =
  | { ok: true; providerId?: string; help: boolean; json: boolean; threshold?: number }
  | { ok: false; error: string };

const USAGE: Record<CliCommand, string> = {
  show: [
    "用法:",
    "  npx @slkiser/opencode-quota show [--provider <服务商 ID>] [--json] [--threshold <百分比>]",
    "",
    "选项:",
    "  --provider <服务商 ID>  显示单个服务商的配额",
    "  --json                    机器可读的 JSON 输出(最近一次已知的配额)",
    "  --threshold <百分比>       配合 --json 使用,当任一完整保存的百分比剩余量低于",
    "                            <百分比>% 时以退出码 1 结束(数据不完整或无法比较时为退出码 2)",
    "  --help, -h                显示帮助",
  ].join("\n"),
  status: [
    "用法:",
    "  npx @slkiser/opencode-quota status [--provider <服务商 ID>] [--json]",
    "",
    "打印与 /quota_status 斜杠命令相同的配额状态诊断信息,",
    "无需启动 OpenCode。",
    "",
    "选项:",
    "  --provider <服务商 ID>  将服务商可用性与实时探测限制为单个服务商",
    "  --json                    机器可读的 JSON 输出:",
    "                            { version, generatedAt, config, providers, pricing, liveProbes }",
    "  --help, -h                显示帮助",
    "",
    "退出码:",
    "  0  成功",
    "  1  错误",
    "  2  没有可比较的服务商数据(仅 --json)",
  ].join("\n"),
};

const THRESHOLD_REDIRECT =
  "status 不支持 --threshold。如需阈值退出码,请使用:opencode-quota show --json --threshold <pct>";

function parseArgs(command: CliCommand, argv: string[]): ParsedArgs {
  let providerId: string | undefined;
  let json = false;
  let threshold: number | undefined;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      return { ok: true, help: true, json: false };
    }

    if (arg === "--json") {
      json = true;
      continue;
    }

    if (arg === "--threshold" || arg.startsWith("--threshold=")) {
      if (command === "status") return { ok: false, error: THRESHOLD_REDIRECT };
      let value: string | undefined;
      if (arg === "--threshold") {
        value = argv[index + 1];
        if (!value || value.startsWith("-")) {
          return { ok: false, error: "--threshold 缺少值。" };
        }
        index += 1;
      } else {
        value = arg.slice("--threshold=".length).trim();
        if (!value) {
          return { ok: false, error: "--threshold 缺少值。" };
        }
      }
      const num = Number(value);
      if (!Number.isFinite(num) || num <= 0) {
        return { ok: false, error: "--threshold 必须是正的有限数字。" };
      }
      threshold = num;
      continue;
    }

    if (arg === "--provider" || arg.startsWith("--provider=")) {
      const value = arg === "--provider" ? argv[index + 1] : arg.slice("--provider=".length).trim();
      if (!value || (arg === "--provider" && value.startsWith("-"))) {
        return { ok: false, error: "--provider 缺少值。" };
      }
      if (providerId) {
        return { ok: false, error: "--provider 只能指定一次。" };
      }
      providerId = value;
      if (arg === "--provider") index += 1;
      continue;
    }

    if (arg.startsWith("-")) {
      return { ok: false, error: `未知选项:${arg}` };
    }

    return { ok: false, error: `意外的参数:${arg}` };
  }

  if (threshold !== undefined && !json) {
    return { ok: false, error: "--threshold 需要配合 --json 使用。" };
  }

  return { ok: true, providerId, help: false, json, threshold };
}

/**
 * Logins OpenCode may not list as providers: the Claude CLI, the Kimi CLI and the Console
 * sign-in. OpenCode lists Go from the Console's own answer; here Go's Console check decides.
 */
async function loadCliAuthenticatedProviderIds(
  anthropicBinaryPath: string,
  directory: string,
  options: { skipClaudeCliProbe?: boolean } = {},
): Promise<string[]> {
  let configDirs: Array<string | undefined> | undefined;
  if (!options.skipClaudeCliProbe) {
    try {
      configDirs = await claudeAgentConfigDirs(directory);
    } catch {
      configDirs = undefined;
    }
  }
  const [anthropicConfigured, kimiGlobalAuth, kimiCnAuth, consoleAuth, agyAcpIds] =
    await Promise.all([
      options.skipClaudeCliProbe
        ? readAnthropicLogins().then(
            (logins) => logins.length > 0,
            () => false,
          )
        : hasAnthropicCredentialsConfigured({ binaryPath: anthropicBinaryPath, configDirs }),
      resolveApiKeyLogin(API_KEY_VENDORS["kimi-code-plan-global"], directory),
      resolveApiKeyLogin(API_KEY_VENDORS["kimi-code-plan-cn"], directory),
      resolveOpenCodeConsoleAuth(),
      readCredentialRows(getQuotaProviderRuntimeIds("google-agy-acp")).then(
        (rows) => [
          ...new Set(
            rows.filter((row) => row.registered !== false).map((row) => row.integrationId),
          ),
        ],
        () => [],
      ),
    ]);

  return [
    ...(anthropicConfigured ? ["anthropic"] : []),
    ...(kimiGlobalAuth.state === "configured" ? ["kimi-code-plan-global"] : []),
    ...(kimiCnAuth.state === "configured" ? ["kimi-code-plan-cn"] : []),
    ...(consoleAuth.state === "none" ? [] : ["opencode-go"]),
    ...agyAcpIds,
  ];
}

/**
 * OpenCode's provider list without OpenCode: its config files that count for `directory`, plus
 * the CLI logins.
 */
export function createCliProviderIdLoader(params: {
  directory: string;
  anthropicBinaryPath: string;
}): ProviderSourceHost["listProviderIds"] {
  let providerIdsPromise: Promise<string[]> | undefined;

  return () => {
    providerIdsPromise ??= (async () => {
      const { declared, inferred } = await loadConfiguredProviderIdSources(params.directory);
      const configuredIds = [...new Set([...declared, ...inferred])];
      // A Claude CLI login belongs to the declared runtime. Stored OpenCode OAuth logins
      // still contribute their own Anthropic provider.
      const skipClaudeCliProbe =
        configuredIds.some((id) => id === "claude-agent" || id === "claude-code") &&
        !configuredIds.includes("anthropic");
      const authenticatedIds = await loadCliAuthenticatedProviderIds(
        params.anthropicBinaryPath,
        params.directory,
        { skipClaudeCliProbe },
      );
      const agyAcpRuntimeIds = getQuotaProviderRuntimeIds("google-agy-acp");
      const hasExplicitAgyAcp =
        declared.some((id) => agyAcpRuntimeIds.includes(id.trim().toLowerCase())) ||
        authenticatedIds.some((id) => agyAcpRuntimeIds.includes(id.trim().toLowerCase()));
      const effectiveInferred =
        inferred.includes("google-agy-acp") &&
        !hasExplicitAgyAcp &&
        (await hasGoogleQuotaRuntimeAvailable(AGY_FLAVOR, params.directory).catch(() => false))
          ? inferred.filter((id) => id !== "google-agy-acp")
          : inferred;
      return [...new Set([...declared, ...effectiveInferred, ...authenticatedIds])];
    })();
    return providerIdsPromise;
  };
}

/** `--provider`: that provider only, as if the settings enabled only it. */
function withOnlyProvider(
  host: ProviderSourceHost,
  providerId: string | undefined,
): ProviderSourceHost {
  if (!providerId) return host;
  const loaded = host.settings();
  const providers = {
    ...loaded.settings.providers,
    off: [
      ...PROVIDER_IDS.filter((id) => id !== offProviderId(providerId)),
      ...loaded.settings.providers.off.filter((id) => id === "external" || id.startsWith("ext-")),
    ],
  };
  const only = { ...loaded, settings: { ...loaded.settings, providers } };
  return { ...host, onlyProviderId: providerId, settings: () => only };
}

function writeLine(stream: Pick<NodeJS.WriteStream, "write">, message: string): void {
  stream.write(message.endsWith("\n") ? message : `${message}\n`);
}

/**
 * Builds one `show` or `status` report in this process, for the folder the command runs in,
 * and prints it. It works with OpenCode closed: logins are read read-only from OpenCode's
 * database, and only while the report runs.
 */
async function runCliReport(params: {
  cwd: string;
  failurePrefix: "显示配额失败" | "生成配额状态失败";
  build: (host: ProviderSourceHost) => Promise<CliReport>;
  stdout: Pick<NodeJS.WriteStream, "write">;
  stderr: Pick<NodeJS.WriteStream, "write">;
  providers: ProviderSourceHost["providers"];
}): Promise<number> {
  // The folder the command runs in stands for OpenCode's session folder.
  const locationDirectory = resolve(params.cwd);
  const unbind = bindCredentialSource(
    createSqliteCredentialSource({ directory: locationDirectory }),
  );
  let unbindPricingSettings = () => {};
  try {
    const workspaceRoot = findGitWorktreeRoot(locationDirectory) ?? locationDirectory;
    // The terminal reads the settings as they are; only OpenCode writes the v5 conversion.
    const loaded = await loadSettings({ projectDir: workspaceRoot });
    unbindPricingSettings = usePricingSettings(() => loaded.settings.providers.pricing);
    const host: ProviderSourceHost = {
      listProviderIds: createCliProviderIdLoader({
        directory: locationDirectory,
        anthropicBinaryPath: loaded.settings.providers.anthropic.binaryPath,
      }),
      workspaceRoot,
      locationDirectory,
      settings: () => loaded,
      providers: params.providers,
    };
    const report = await params.build(host);
    params.stdout.write(report.stdout);
    params.stderr.write(report.stderr);
    return report.exitCode;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeLine(params.stderr, `${params.failurePrefix}: ${message}`);
    return 1;
  } finally {
    unbind();
    unbindPricingSettings();
  }
}

/** Parses the arguments, prints the usage or an argument error, else runs the report. */
async function runCliCommand(
  command: CliCommand,
  options: RunCliCommandOptions,
  build: (
    host: ProviderSourceHost,
    args: { providerId?: string; json: boolean; threshold?: number },
  ) => Promise<CliReport>,
): Promise<number> {
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;

  const parsed = parseArgs(command, options.argv ?? process.argv.slice(3));
  if (!parsed.ok) {
    writeLine(stderr, parsed.error);
    writeLine(stderr, USAGE[command]);
    return 1;
  }

  if (parsed.help) {
    writeLine(stdout, USAGE[command]);
    return 0;
  }

  const providerId = parsed.providerId
    ? (getCanonicalQuotaProviderId(parsed.providerId) ??
      (await externalProviderId(parsed.providerId)))
    : undefined;
  if (parsed.providerId && !providerId) {
    writeLine(stderr, `未知服务商:${parsed.providerId}`);
    return 1;
  }

  return runCliReport({
    cwd: options.cwd ?? process.cwd(),
    failurePrefix: command === "show" ? "显示配额失败" : "生成配额状态失败",
    build: (host) => build(host, { ...parsed, providerId }),
    stdout,
    stderr,
    providers: options.providers,
  });
}

export function runCliShowCommand(options: RunCliCommandOptions = {}): Promise<number> {
  return runCliCommand("show", options, (host, args) => {
    const only = withOnlyProvider(host, args.providerId);
    return args.json
      ? buildCliShowJson({ host: only, threshold: args.threshold })
      : buildCliShowText(only);
  });
}

/** `status`: the same Quota Status diagnostics as /quota_status, without OpenCode. */
export function runCliStatusCommand(options: RunCliCommandOptions = {}): Promise<number> {
  return runCliCommand("status", options, (host, args) =>
    buildCliStatus({ host, providerId: args.providerId, json: args.json }),
  );
}
