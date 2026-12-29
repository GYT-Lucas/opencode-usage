/**
 * Tools for AI agents: read the server settings, change the provider, checking and pricing
 * settings, and add, test and remove custom providers. Words, export and telemetry
 * are the user's, edited in the quota window or the settings file. Every write
 * holds the settings lock and goes into OpenCode Quota's own settings file, never opencode.json,
 * through the settings the server holds, so the server uses it once the tool answers.
 *
 * Keys: a provider added by an agent is saved switched off (`"enabled": false`), so it is never
 * fetched and its key is never sent until the user switches it on. No tool switches a provider
 * on. Every answer is cleaned in one place: each key the plugin can read, and anything in a
 * known key format, is replaced before the agent sees it.
 */
import {
  isLikelySecretVariable,
  looksSecret,
  REDACTED,
  redactJson,
  secretValuesRedactor,
} from "./core/redact.js";
import { rowsFromProviderResult } from "./core/rows.js";
import { getProviderConfigSettings } from "./lib/api-key-resolver.js";
import { resolveEnvTemplate } from "./lib/env-template.js";
import { isRecord } from "./lib/json-guards.js";
import { readCredentialRows } from "./lib/opencode-auth.js";
import { readOpenCodeConfigs } from "./lib/opencode-config-files.js";
import {
  describeQuotaProviderRequest,
  QUOTA_PROVIDER_FIELDS,
  QUOTA_PROVIDERS_AGGREGATE_ID,
  type QuotaProviderDefinition,
} from "./lib/quota-providers.js";
import type { AccountResult, ProviderFetchResult } from "./providers/contract.js";
import { checkDefinition } from "./providers/quota-providers.js";
import {
  checkSetting,
  describeRule,
  type LiveSettings,
  SETTINGS_SCHEMA,
  type Settings,
  type SettingsIssue,
  type SettingsPatch,
  settingsPath,
} from "./settings/index.js";

type QuotaAgentToolsHost = {
  /** The providers OpenCode serves now; a custom provider shows only when its providerId is one. */
  openCodeProviderIds(): Promise<readonly string[]>;
  /** The folder OpenCode runs the session in; OpenCode's config files that count start here. */
  locationDirectory: string;
  /** The settings the server holds; an edit through them is in use when it resolves. */
  settings: Pick<LiveSettings, "current" | "edit" | "editFile">;
};

/** A tool as `ctx.tool.transform(editor => editor.add(tool))` takes it. */
type QuotaAgentTool = {
  name: string;
  description: string;
  input: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
    additionalProperties: false;
  };
  execute(input: unknown): Promise<{ content: string }>;
};

/** What a tool reports back to the agent, as JSON text. */
type ToolResult = Record<string, unknown>;

/** Replaces every key in one string; see `secretValuesRedactor`. */
type Redact = (text: string) => string;

/** The top-level settings agents may change; the user changes the others in /quota_settings. */
const AGENT_GROUPS: readonly string[] = ["providers"];

const TOP_LEVEL_SETTINGS: ReadonlySet<string> = new Set(
  Object.keys(SETTINGS_SCHEMA).map((key) => key.split(".")[0]),
);

const DEFINITION_SECRET_MESSAGE =
  "看起来像密钥或其他机密，因此未保存任何内容。请把密钥放进环境变量，" +
  "并将 apiKeyEnv 设为变量名；省略 apiKeyEnv 则使用 OpenCode 的密钥。";

function switchOnStep(): string {
  return (
    `请让用户打开它：在 ${settingsPath()} 中设置 "enabled": true，或前往 ` +
    "/quota_settings → 服务商"
  );
}

const SETTING_SECRET_MESSAGE = "看起来像密钥或其他机密，因此未保存任何内容";

/** A top-level definition field that would hold a secret; `apiKeyEnv` holds only a name. */
const SECRET_FIELD_PATTERN = /key|token|secret|passw|bearer|cookie|credential|authorization/i;

/** Fields holding names (ids, model names, URLs, JSON paths): long runs pass in them. */
const NAME_FIELDS: ReadonlySet<string> = new Set([
  "id",
  "providerId",
  "modelIds",
  "url",
  "path",
  "rowsPath",
  "pricingModelMap",
]);

/** The validator's rule for an environment variable name, the only thing apiKeyEnv holds. */
const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]*$/;

/**
 * True when a value holds a string, or a property name, that looks like a secret. Property names
 * are checked like ids (a pricingModelMap is keyed by model ids).
 */
function holdsSecret(value: unknown, isName: boolean): boolean {
  if (typeof value === "string") return looksSecret(value, { isName });
  if (Array.isArray(value)) return value.some((item) => holdsSecret(item, isName));
  if (isRecord(value)) {
    return Object.entries(value).some(
      ([name, item]) =>
        looksSecret(name, { isName: true }) || holdsSecret(item, isName || NAME_FIELDS.has(name)),
    );
  }
  return false;
}

/**
 * The definition fields that look like they hold a secret. An issue names a definition field, or
 * the position of a field definitions do not have; never a name from the input. A field named
 * like a secret is refused whatever it holds; a valid variable name in apiKeyEnv is only a name.
 */
function definitionSecretIssues(definition: Record<string, unknown>): SettingsIssue[] {
  return Object.entries(definition).flatMap(([field, value], index): SettingsIssue[] => {
    if (field === "apiKeyEnv" && typeof value === "string" && VARIABLE_NAME.test(value)) return [];
    if (QUOTA_PROVIDER_FIELDS.includes(field)) {
      return holdsSecret(value, NAME_FIELDS.has(field))
        ? [{ key: `definition.${field}`, message: DEFINITION_SECRET_MESSAGE }]
        : [];
    }
    const secret =
      SECRET_FIELD_PATTERN.test(field) ||
      looksSecret(field, { isName: true }) ||
      holdsSecret(value, false);
    return secret
      ? [{ key: "definition", message: `第 ${index + 1} 个字段${DEFINITION_SECRET_MESSAGE}` }]
      : [];
  });
}

/**
 * Every key the plugin can read: variables named like keys or named by a switched-on custom
 * provider; keys in the OpenCode config files that count; and API-key logins saved in OpenCode
 * for the providers OpenCode has. OAuth tokens are not read (that could refresh them); the key
 * shapes in core/redact.ts cover them. The key of a switched-off provider (and of one a tool
 * saves, always switched off) is never read: until the user switches it on, nothing touches it.
 */
async function credentialValues(host: QuotaAgentToolsHost): Promise<string[]> {
  const sources = host.settings
    .current()
    .settings.providers.custom.filter((definition) => definition.enabled !== false)
    .map((definition) => ({
      variable: definition.mode === "remote-api" ? definition.apiKeyEnv : undefined,
      providerId: definition.providerId,
    }));
  const variables = new Set(
    Object.keys(process.env).filter((name) => isLikelySecretVariable(name, process.env[name])),
  );
  for (const { variable } of sources) {
    if (typeof variable === "string") variables.add(variable);
  }
  const values: unknown[] = [...variables].map((name) => process.env[name]);

  for (const { config } of await readOpenCodeConfigs(host.locationDirectory)) {
    const providerIds = [config.provider, config.providers].flatMap((group) =>
      isRecord(group) ? Object.keys(group) : [],
    );
    for (const providerId of providerIds) {
      const apiKey = getProviderConfigSettings(config, providerId)?.apiKey;
      if (typeof apiKey === "string") values.push(resolveEnvTemplate(apiKey.trim()));
    }
  }

  const providerIds = new Set([
    ...(await host.openCodeProviderIds()),
    ...sources.map(({ providerId }) => providerId),
  ]);
  const logins = await readCredentialRows([...providerIds], { methods: ["key"] });
  values.push(...logins.map((row) => row.value.key));

  return values.flatMap((value) =>
    typeof value === "string" && value.trim() ? [value.trim()] : [],
  );
}

function valueAt(settings: Settings, key: string): unknown {
  return key
    .split(".")
    .reduce<unknown>((value, part) => (isRecord(value) ? value[part] : undefined), settings);
}

/** Where each remote custom provider reads its API key: a variable name, never its value. */
function apiKeySources(definitions: readonly QuotaProviderDefinition[]): ToolResult[] {
  return definitions.flatMap((definition): ToolResult[] => {
    if (definition.mode !== "remote-api") return [];
    if (!definition.apiKeyEnv) {
      return [
        {
          provider: definition.id,
          apiKeyEnv: null,
          readsFrom: `服务商 "${definition.providerId}" 在 OpenCode 中的 API 密钥`,
        },
      ];
    }
    return [
      {
        provider: definition.id,
        apiKeyEnv: definition.apiKeyEnv,
        isSet: Boolean(process.env[definition.apiKeyEnv]?.trim()),
      },
    ];
  });
}

async function getSettings(host: QuotaAgentToolsHost): Promise<ToolResult> {
  const loaded = host.settings.current();
  const fromFile = new Set(loaded.fromFile);
  const settings = Object.fromEntries(
    Object.entries(SETTINGS_SCHEMA).map(([key, rule]) => [
      key,
      {
        value: valueAt(loaded.settings, key),
        from: fromFile.has(key) ? "file" : "default",
        allowed:
          rule.kind === "customProviders"
            ? "自定义服务商定义列表；请用 quota_provider_add 和 quota_provider_remove 修改"
            : describeRule(rule),
      },
    ]),
  );
  const notes = [
    `quota_settings_set 只修改 ${AGENT_GROUPS.join(", ")}，以嵌套对象表示，例如 ` +
      '{ "providers": { "checking": { "minIntervalMs": 600000 } } }；null 重置一个键。其余设置由用户在 ' +
      "/quota_settings 中修改。",
    "所有配额设置都在这个文件里。显示类设置由用户在 /quota_settings 中修改。",
  ];
  if (!loaded.exists && loaded.conversion) {
    notes.push(
      `文件尚不存在：标记为 "file" 的值来自 ${loaded.conversion.sources.join(", ")}。第一次修改会写出该文件。`,
    );
  }
  return {
    file: loaded.path,
    fileExists: loaded.exists,
    settings,
    apiKeys: apiKeySources(loaded.settings.providers.custom),
    ...(loaded.issues.length > 0 ? { problemsInFile: loaded.issues } : {}),
    notes,
  };
}

/** True when a patch would change the custom providers, which only the provider tools do. */
function touchesCustomProviders(patch: Record<string, unknown>): boolean {
  if (!Object.hasOwn(patch, "providers")) return false;
  const providers = patch.providers;
  return providers === null || (isRecord(providers) && Object.hasOwn(providers, "custom"));
}

/**
 * What an agent may not change in a patch; checked before anything is saved. An issue names a
 * settings key, or the position of a name that is not one; never a name from the patch. Names
 * deeper in a group are checked by the save, which reports them the same way.
 */
function patchIssues(patch: Record<string, unknown>): SettingsIssue[] {
  const agentGroups = AGENT_GROUPS.join(", ");
  const issues = Object.entries(patch).flatMap(([group, value], index): SettingsIssue[] => {
    const position = `补丁的第 ${index + 1} 个键`;
    if (group.includes(".")) {
      return [
        {
          key: "patch",
          message: `请用嵌套对象，不要用带点的键（${position}），例如 { "providers": { "checking": { "minIntervalMs": 600000 } } }`,
        },
      ];
    }
    if (!TOP_LEVEL_SETTINGS.has(group)) {
      return [
        {
          key: "patch",
          message: `未知设置（${position}）；代理可修改：${agentGroups}`,
        },
      ];
    }
    if (!AGENT_GROUPS.includes(group)) {
      return [
        {
          key: group,
          message: `${group} 由用户在 /quota_settings 中修改；代理可修改：${agentGroups}`,
        },
      ];
    }
    return holdsSecret(value, false) ? [{ key: group, message: SETTING_SECRET_MESSAGE }] : [];
  });
  if (touchesCustomProviders(patch)) {
    issues.push({
      key: "providers.custom",
      message:
        "自定义服务商请用 quota_provider_add 和 quota_provider_remove 修改；" +
        "重置其他服务商设置请把每一项设为 null",
    });
  }
  return issues;
}

async function setSettings(input: unknown, host: QuotaAgentToolsHost): Promise<ToolResult> {
  const patch = isRecord(input) ? input.patch : undefined;
  const issues = isRecord(patch) ? patchIssues(patch) : [{ key: "patch", message: "应为设置对象" }];
  if (issues.length > 0) return { ok: false, issues, message: "未保存任何内容。" };
  // Agents may also write settings /quota_settings does not show, such as the Claude CLI path.
  const saved = await host.settings.edit(() => patch as SettingsPatch, { allowFileOnly: true });
  if (!saved.ok) return { ok: false, issues: saved.issues, message: "未保存任何内容。" };
  return {
    ok: true,
    file: settingsPath(),
    diff: saved.diff,
    message: saved.diff.length > 0 ? "已保存。" : "没有更改。",
  };
}

/** A list with a bad entry loads as empty, so changing it would drop every entry the user has. */
function customProviderIssues(issues: readonly SettingsIssue[]): SettingsIssue[] {
  return issues.filter((issue) => issue.key.startsWith("providers.custom"));
}

function fixFileFirst(problems: SettingsIssue[]): ToolResult {
  return {
    ok: false,
    issues: problems,
    message: `未做任何更改：请先修复 ${settingsPath()} 中的自定义服务商。`,
  };
}

/** The id the caller sent is not repeated; the ids in the file are listed instead. */
function notFound(ids: readonly string[]): ToolResult {
  return { ok: false, message: "没有该 id 的自定义服务商。", ids };
}

/**
 * The rows the sidebar would show for one reply of a definition, or why there are none. Row
 * ids are made from the names and ids in them, so every string in them is redacted first, to a
 * placeholder a row id may hold.
 */
function testedRows(account: AccountResult, redact: Redact): ToolResult {
  const result: ProviderFetchResult = { attempted: true, accounts: [account], debug: [] };
  const fetched = rowsFromProviderResult(
    QUOTA_PROVIDERS_AGGREGATE_ID,
    redactJson(result, (text) => redact(text).replaceAll(REDACTED, "已脱敏")) as typeof result,
  );
  const problems = fetched.debug.map((detail) => detail.value);
  if (fetched.rows.length === 0) {
    return { ok: false, error: "响应中没有可读取的行。", problems };
  }
  return { ok: true, rows: fetched.rows, ...(problems.length > 0 ? { problems } : {}) };
}

/**
 * One fetch of one switched-on definition now, as the rows the sidebar would show, or why it
 * failed. Its key is read the way the plugin reads it.
 */
async function testFetch(
  definition: QuotaProviderDefinition,
  directory: string,
  requestTimeoutMs: number,
  redact: Redact,
): Promise<ToolResult> {
  if (definition.enabled === false) {
    return { ok: false, error: `未测试：它处于停用状态。${switchOnStep()}；然后再测试。` };
  }
  const checked = await checkDefinition(definition, directory, requestTimeoutMs);
  if (checked.missingKey) {
    return {
      ok: false,
      error:
        `未找到 API 密钥。它从 ${describeQuotaProviderRequest(definition)?.key} 读取。` +
        "用户把它保存到那里并重启 OpenCode；然后运行 quota_provider_test。",
    };
  }
  if (checked.failure) return { ok: false, error: checked.failure };
  return testedRows(checked.account, redact);
}

/** Why a saved definition would still not show, so the agent can fix it. */
async function visibilityNotes(
  definition: QuotaProviderDefinition,
  settings: Settings,
  host: QuotaAgentToolsHost,
): Promise<string[]> {
  const notes: string[] = [];
  const off = settings.providers.off;
  if (off.includes("custom")) {
    notes.push(
      'providers.off 列出了 "custom"，因此不显示自定义服务商；请用 quota_settings_set 移除它。',
    );
  }
  let openCodeIds: readonly string[] | undefined;
  try {
    openCodeIds = await host.openCodeProviderIds();
  } catch {
    // Without the list, say nothing rather than guess.
  }
  if (openCodeIds && !openCodeIds.includes(definition.providerId)) {
    notes.push(
      `OpenCode 没有服务商 "${definition.providerId}"，因此不会显示。请把 ` +
        `providerId 设为它对应的 OpenCode 服务商；OpenCode 现有：${openCodeIds.join(", ")}。`,
    );
  }
  return notes;
}

async function addProvider(input: unknown, host: QuotaAgentToolsHost): Promise<ToolResult> {
  const definition = isRecord(input) ? input.definition : undefined;
  if (!isRecord(definition)) {
    return {
      ok: false,
      issues: [{ key: "definition", message: "应为对象" }],
      message: "未保存任何内容。",
    };
  }
  const secrets = definitionSecretIssues(definition);
  if (secrets.length > 0) return { ok: false, issues: secrets, message: "未保存任何内容。" };

  // Written as the agent sent it, so the file gets no filled-in defaults; a label that only
  // repeats the id is left out. Always switched off, also when it replaces one that was on.
  const { label, ...withoutLabel } = definition;
  const entry = { ...(label === definition.id ? withoutLabel : definition), enabled: false };
  // The entry alone, so its problems point into it; the save checks the whole list.
  const alone = checkSetting("providers.custom", [entry]);
  if (alone.issues.length > 0) {
    return {
      ok: false,
      issues: alone.issues.map((issue) => ({
        ...issue,
        key: issue.key.replace(/^providers\.custom\[0\]/, "definition"),
      })),
      message: "未保存任何内容。请修复定义后重新添加。",
    };
  }
  const added = (alone.value as QuotaProviderDefinition[])[0];
  let problems: SettingsIssue[] = [];
  let replaced = false;
  const saved = await host.settings.editFile((current, issues) => {
    problems = customProviderIssues(issues);
    if (problems.length > 0) return undefined;
    const at = current.providers.custom.findIndex((item) => item.id === added.id);
    replaced = at !== -1;
    // Only this entry changes (-1 appends), so the others keep their comments.
    return [{ path: ["providers", "custom", at], value: entry }];
  });
  if (problems.length > 0) return fixFileFirst(problems);
  if (!saved.ok) return { ok: false, issues: saved.issues, message: "未保存任何内容。" };

  // What the user checks before switching it on: where the key would go, and from where.
  const request = describeQuotaProviderRequest(added);
  const check = request ? `，先确认 ${request.url} 可以获取 ${request.key}` : "";
  const notes = await visibilityNotes(added, host.settings.current().settings, host);
  return {
    ok: true,
    [replaced ? "replaced" : "added"]: added.id,
    file: settingsPath(),
    enabled: false,
    ...(request ? { request } : {}),
    ...(notes.length > 0 ? { notes } : {}),
    message:
      `已保存，处于停用状态：暂不抓取，也不会发送其密钥。${switchOnStep()}` +
      `${check}；然后用 quota_provider_test 测试。`,
  };
}

async function testProvider(
  input: unknown,
  host: QuotaAgentToolsHost,
  redact: Redact,
): Promise<ToolResult> {
  const id = isRecord(input) ? input.id : undefined;
  const loaded = host.settings.current();
  const definitions = loaded.settings.providers.custom;
  const definition = definitions.find((item) => item.id === id);
  if (!definition) {
    const problems = customProviderIssues(loaded.issues);
    return {
      ...notFound(definitions.map((item) => item.id)),
      ...(problems.length > 0 ? { problemsInFile: problems } : {}),
    };
  }
  const test = await testFetch(
    definition,
    host.locationDirectory,
    loaded.settings.providers.checking.requestTimeoutMs,
    redact,
  );
  const notes = await visibilityNotes(definition, loaded.settings, host);
  return { id: definition.id, ...test, ...(notes.length > 0 ? { notes } : {}) };
}

async function removeProvider(input: unknown, host: QuotaAgentToolsHost): Promise<ToolResult> {
  const id = isRecord(input) ? input.id : undefined;
  let problems: SettingsIssue[] = [];
  let ids: string[] = [];
  let found = false;
  const saved = await host.settings.editFile((current, issues) => {
    problems = customProviderIssues(issues);
    if (problems.length > 0) return undefined;
    ids = current.providers.custom.map((item) => item.id);
    const at = typeof id === "string" ? ids.indexOf(id) : -1;
    found = at !== -1;
    // Only this entry goes, so the others keep their comments.
    return found ? [{ path: ["providers", "custom", at], value: undefined }] : undefined;
  });
  if (problems.length > 0) return fixFileFirst(problems);
  if (!saved.ok) return { ok: false, issues: saved.issues, message: "未删除任何内容。" };
  if (!found) return notFound(ids);
  return {
    ok: true,
    removed: id,
    remaining: ids.filter((item) => item !== id),
    message: "已删除。",
  };
}

function tool(
  host: QuotaAgentToolsHost,
  name: string,
  description: string,
  properties: QuotaAgentTool["input"]["properties"],
  run: (input: unknown, redact: Redact) => Promise<ToolResult>,
): QuotaAgentTool {
  return {
    name,
    description,
    input: {
      type: "object",
      properties,
      // Every input is required; an empty list is not valid in every JSON Schema draft.
      ...(Object.keys(properties).length > 0 ? { required: Object.keys(properties) } : {}),
      additionalProperties: false,
    },
    async execute(input) {
      let redact: Redact;
      try {
        redact = secretValuesRedactor(await credentialValues(host));
      } catch {
        const message = "未执行任何操作：无法读取需要从响应中隐藏的已存密钥。";
        return { content: JSON.stringify({ ok: false, message }, null, 2) };
      }
      let result: ToolResult;
      try {
        result = await run(input, redact);
      } catch (error) {
        // A thrown error would reach the agent as an internal failure without its reason.
        result = { ok: false, message: error instanceof Error ? error.message : String(error) };
      }
      // The one place answers are cleaned: whatever a file or an endpoint holds, no key gets out.
      // Each string is cleaned on its own, so a replacement never reaches the JSON around it.
      return { content: JSON.stringify(redactJson(result, redact), null, 2) };
    },
  };
}

const ID_INPUT = { type: "string", description: "自定义服务商的 id。" };

const DEFINITION_EXAMPLE = JSON.stringify({
  id: "my-gateway-quota",
  providerId: "my-gateway",
  mode: "remote-api",
  url: "https://gateway.example/v1/quota",
  format: "quota-v1",
  apiKeyEnv: "MY_GATEWAY_API_KEY",
});

export function quotaAgentTools(host: QuotaAgentToolsHost): QuotaAgentTool[] {
  return [
    tool(
      host,
      "quota_settings_get",
      "读取 OpenCode 用量统计的服务端设置。返回每个值及其来源（文件或默认值）与可选值、" +
        "文件路径，以及每个自定义服务商从哪个变量读取密钥。",
      {},
      () => getSettings(host),
    ),
    tool(
      host,
      "quota_settings_set",
      "用嵌套对象的合并补丁修改 OpenCode 用量统计的服务商（providers）、检查（checking）或定价（pricing）设置；" +
        "null 重置一个键。返回变更内容或问题列表（不会保存任何内容）。自定义服务商请用 " +
        "quota_provider_add 和 quota_provider_remove。",
      {
        patch: {
          type: "object",
          description:
            '要修改的嵌套设置，例如 { "providers": { "checking": { "minIntervalMs": 600000 } } }。',
        },
      },
      (input) => setSettings(input, host),
    ),
    tool(
      host,
      "quota_provider_add",
      "添加一个自定义 OpenCode 用量统计服务商，或替换同 id 的已有项。保存时默认停用；" +
        "用户打开它之后（设置文件或 /quota_settings → 服务商），quota_provider_test 才会抓取。" +
        "定义中不写密钥：apiKeyEnv 指定保存密钥的变量名；省略时使用 OpenCode 为 providerId 保存的密钥。" +
        "规则：" +
        "https://github.com/slkiser/opencode-quota/blob/main/docs/readme/providers.md#custom-providers",
      {
        definition: {
          type: "object",
          description: `一个自定义服务商定义，例如 ${DEFINITION_EXAMPLE}。`,
        },
      },
      (input) => addProvider(input, host),
    ),
    tool(
      host,
      "quota_provider_test",
      "按 id 立即抓取一个已启用的自定义 OpenCode 用量统计服务商。返回数据行或错误。",
      { id: ID_INPUT },
      (input, redact) => testProvider(input, host, redact),
    ),
    tool(
      host,
      "quota_provider_remove",
      "按 id 删除一个自定义 OpenCode 用量统计服务商。返回剩余的 id。",
      { id: ID_INPUT },
      (input) => removeProvider(input, host),
    ),
  ];
}
