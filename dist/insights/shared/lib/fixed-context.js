import { formatTokens } from "./core.js";
import {
  chartAxis,
  chartColumns,
  meterBar,
  packParts,
  part,
  richLine,
  stackedBar,
  textOf,
  truncateRich,
} from "./graph.js";
import {
  count,
  fitRichTable,
  formatCount,
  formatPercent,
  formatTableRow,
  truncate,
  richTableRow,
} from "./panel-data.js";
export const CONTEXT_SESSION_KEYS = [
  "shell",
  "reasoning",
  "files",
  "compaction",
  "chat",
  "media",
  "codemode",
  "agents",
  "notices",
];
export const CONTEXT_SETUP_KEYS = [
  "cm_catalog",
  "skills",
  "mcp",
  "baseline",
  "agents_global",
  "agents_local",
];
export const FIXED_CONTEXT_ROW_KEYS = [...CONTEXT_SESSION_KEYS, ...CONTEXT_SETUP_KEYS];
export const FIXED_CONTEXT_ROW_NAMES = {
  shell: "Shell",
  reasoning: "思考",
  files: "文件",
  compaction: "检查点",
  chat: "消息",
  media: "图片",
  codemode: "Code Mode",
  agents: "子代理",
  notices: "通知",
  cm_catalog: "工具目录",
  skills: "技能",
  mcp: "MCP 指引",
  baseline: "系统",
  agents_global: "AGENTS.md（全局）",
  agents_local: "AGENTS.md（项目）",
};
const CATEGORY_TONE = {
  shell: "success",
  reasoning: "warning",
  files: "accent",
  compaction: "muted",
  chat: "base",
  media: "accent",
  codemode: "success",
  agents: "accent",
  notices: "muted",
  cm_catalog: "success",
  skills: "accent",
  mcp: "base",
  baseline: "muted",
  agents_global: "accent",
  agents_local: "muted",
};
const ZERO_ROWS = () => Object.fromEntries(FIXED_CONTEXT_ROW_KEYS.map((key) => [key, 0]));
const finiteNonNegative = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
const isContextKey = (value) => typeof value === "string" && FIXED_CONTEXT_ROW_KEYS.includes(value);
/** Map a local attribution source key to the native context category. */
export function contextCategoryOfSource(key) {
  if (key === "shell") return "shell";
  if (key === "prompt") return "chat";
  if (key === "subagent result" || key === "background") return "agents";
  if (key === "notice") return "notices";
  if (key === "compaction") return "compaction";
  if (key === "skill" || key.startsWith("skill:")) return "skills";
  if (key === "reasoning") return "reasoning";
  if (key === "image" || key === "media") return "media";
  // Tool outputs and file reads/writes dominate between-step growth.
  return "files";
}
export const CONTEXT_TOP_ITEMS = 20;
export const SKILL_OVERHEAD_CHARS = 433;
export const SKILL_ENTRY_CHARS = 85;
export function fixedContextUsageOf(raw) {
  if (raw === null || typeof raw !== "object") return undefined;
  const value = raw;
  let direct = value;
  if (
    value.data !== null &&
    typeof value.data === "object" &&
    value.prompt === undefined &&
    value.buckets === undefined
  ) {
    direct = value.data;
  }
  if (direct === null || typeof direct !== "object") return undefined;
  const record = direct;
  // Accept a response with any of the fields contextUsage documents.
  if (
    record.prompt === undefined &&
    record.window === undefined &&
    record.buckets === undefined &&
    record.cache === undefined &&
    record.steps === undefined
  ) {
    return undefined;
  }
  return record;
}
export function normalizeSkills(raw) {
  const value = raw;
  const list = Array.isArray(raw) ? raw : Array.isArray(value?.data) ? value.data : [];
  const out = [];
  for (const item of list) {
    if (item === null || typeof item !== "object") continue;
    const entry = item;
    if (typeof entry.id !== "string" || typeof entry.name !== "string") continue;
    out.push({
      id: entry.id,
      name: entry.name,
      ...(typeof entry.description === "string" ? { description: entry.description } : {}),
      ...(typeof entry.autoinvoke === "boolean" ? { autoinvoke: entry.autoinvoke } : {}),
    });
  }
  return out;
}
function skillSplit(sum, skills) {
  const valid = skills.filter(
    (skill) =>
      skill.autoinvoke !== false &&
      typeof skill.description === "string" &&
      skill.description.trim() !== "" &&
      (skill.id !== "" || skill.name !== ""),
  );
  if (valid.length === 0) return { names: [], count: 0 };
  const entries = valid.map((skill) => ({
    label: skill.id || skill.name,
    weight:
      skill.id.length + skill.name.length + (skill.description?.length ?? 0) + SKILL_ENTRY_CHARS,
  }));
  const total = SKILL_OVERHEAD_CHARS + entries.reduce((sum, entry) => sum + entry.weight, 0);
  return {
    names: entries
      .map((entry) => ({ label: entry.label, tokens: sum * (entry.weight / total) }))
      .sort((a, b) => b.tokens - a.tokens || a.label.localeCompare(b.label)),
    count: valid.length,
  };
}
function sortedNames(map) {
  return [...map.values()].sort((a, b) => b.tokens - a.tokens || a.label.localeCompare(b.label));
}
/** Legacy hosts without buckets: derive the setup categories from prompt/system+tools. */
function applyLegacyPrompt(rows, names, usage, skills) {
  const add = (key, label, tokens) => {
    if (!(tokens > 0) || label === "") return;
    rows[key] += tokens;
    const map = names.get(key) ?? new Map();
    const existing = map.get(label);
    if (existing !== undefined) existing.tokens += tokens;
    else map.set(label, { label, tokens });
    names.set(key, map);
  };
  const systemParts = Array.isArray(usage.prompt?.system) ? usage.prompt.system : [];
  for (const part of systemParts) {
    if (
      part === null ||
      typeof part !== "object" ||
      typeof part.label !== "string" ||
      typeof part.source !== "string"
    )
      continue;
    const tokens = finiteNonNegative(part.tokens);
    const source = part.source;
    if (source.startsWith("agent/") || source === "core/agent") add("baseline", part.label, tokens);
    else if (source === "core/instructions" || source === "core/cwd-instructions")
      add("agents_local", part.label, tokens);
    else if (source === "core/skill-guidance") {
      // The old host reported only the aggregate skills guidance; split its
      // tokens by the catalog entries below instead of naming the guidance.
      rows.skills += tokens;
    } else if (source === "core/mcp-guidance") add("mcp", part.label, tokens);
    else if (
      source === "core/system" ||
      source === "core/system-model" ||
      source === "core/codemode"
    )
      add("baseline", part.label, tokens);
    else add("baseline", part.label, tokens);
  }
  const rawTools = Array.isArray(usage.prompt?.tools) ? usage.prompt.tools : [];
  for (const tool of rawTools) {
    if (tool === null || typeof tool !== "object" || typeof tool.label !== "string") continue;
    add("cm_catalog", tool.label, finiteNonNegative(tool.tokens));
  }
  if (rows.skills > 0 && (names.get("skills")?.size ?? 0) === 0) {
    const split = skillSplit(rows.skills, skills);
    if (split.count > 0)
      names.set("skills", new Map(split.names.map((entry) => [entry.label, entry])));
  }
}
function normalizeWindow(raw) {
  if (raw === null || typeof raw !== "object") return undefined;
  const record = raw;
  const measured = finiteNonNegative(record.measured);
  const limit = finiteNonNegative(record.limit);
  if (!(measured > 0) && !(limit > 0)) return undefined;
  const model =
    record.model !== null && typeof record.model === "object" ? record.model : undefined;
  const modelLabel =
    model !== undefined && typeof model.id === "string"
      ? `${typeof model.providerID === "string" ? `${model.providerID}/` : ""}${model.id}`
      : undefined;
  return {
    measured,
    limit,
    ...(typeof record.compactionTrigger === "number"
      ? { compactionTrigger: finiteNonNegative(record.compactionTrigger) }
      : {}),
    ...(typeof record.reserve === "number" ? { reserve: finiteNonNegative(record.reserve) } : {}),
    ...(typeof record.lastOutput === "number"
      ? { lastOutput: finiteNonNegative(record.lastOutput) }
      : {}),
    ...(typeof record.lastReasoning === "number"
      ? { lastReasoning: finiteNonNegative(record.lastReasoning) }
      : {}),
    ...(modelLabel !== undefined ? { model: modelLabel } : {}),
  };
}
function normalizeCache(raw) {
  if (raw === null || typeof raw !== "object") return undefined;
  const record = raw;
  const numbers = (value) => {
    if (value === null || typeof value !== "object") return undefined;
    const entry = value;
    return {
      input: finiteNonNegative(entry.input),
      cacheRead: finiteNonNegative(entry.cacheRead),
      cacheWrite: finiteNonNegative(entry.cacheWrite),
    };
  };
  const last = numbers(record.last);
  const session = numbers(record.session);
  if (last === undefined && session === undefined) return undefined;
  return {
    ...(last !== undefined ? { last } : {}),
    ...(session !== undefined ? { session } : {}),
    ...(typeof record.misses === "number" ? { misses: finiteNonNegative(record.misses) } : {}),
  };
}
function normalizeSteps(raw) {
  if (!Array.isArray(raw)) return undefined;
  const out = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const entry = item;
    const prompt = finiteNonNegative(entry.prompt);
    const input = finiteNonNegative(entry.input);
    const cacheRead = finiteNonNegative(entry.cacheRead);
    const cacheWrite = finiteNonNegative(entry.cacheWrite);
    if (prompt <= 0 && input <= 0 && cacheRead <= 0 && cacheWrite <= 0) {
      if (entry.delta === undefined) continue;
    }
    out.push({
      ...(typeof entry.seq === "number" ? { seq: finiteNonNegative(entry.seq) } : {}),
      ...(typeof entry.messageID === "string" ? { messageID: entry.messageID } : {}),
      prompt: prompt > 0 ? prompt : input + cacheRead + cacheWrite,
      input,
      output: finiteNonNegative(entry.output),
      reasoning: finiteNonNegative(entry.reasoning),
      cacheRead,
      cacheWrite,
      delta: typeof entry.delta === "number" && Number.isFinite(entry.delta) ? entry.delta : 0,
      ...(isContextKey(entry.primary) ? { primary: entry.primary } : {}),
      ...(typeof entry.label === "string" ? { label: entry.label } : {}),
    });
  }
  return out;
}
/** Normalise one host contextUsage answer into the snapshot payload. */
export function fixedContextOfSample(sample, usage, skills = []) {
  const rows = ZERO_ROWS();
  const names = new Map();
  const counts = {};
  const rawBuckets = Array.isArray(usage.buckets) ? usage.buckets : [];
  if (rawBuckets.length > 0) {
    for (const bucket of rawBuckets) {
      if (bucket === null || typeof bucket !== "object" || !isContextKey(bucket.id)) continue;
      const items = Array.isArray(bucket.items) ? bucket.items : [];
      const itemTokens = items.reduce((sum, item) => sum + finiteNonNegative(item?.tokens), 0);
      const tokens = finiteNonNegative(bucket.tokens) || itemTokens;
      rows[bucket.id] += tokens;
      if (typeof bucket.count === "number" && Number.isFinite(bucket.count)) {
        counts[bucket.id] = Math.max(counts[bucket.id] ?? 0, Math.trunc(bucket.count));
      }
      if (items.length > 0) {
        const map = names.get(bucket.id) ?? new Map();
        for (const item of items) {
          if (
            item === null ||
            typeof item !== "object" ||
            typeof item.label !== "string" ||
            item.label === ""
          )
            continue;
          const entryTokens = finiteNonNegative(item.tokens);
          const label = item.label;
          const ref = item.ref;
          const existing = map.get(label);
          const addChars =
            typeof item.chars === "number" ? finiteNonNegative(item.chars) : undefined;
          if (existing !== undefined) {
            existing.tokens += entryTokens;
            if (addChars !== undefined) existing.chars = (existing.chars ?? 0) + addChars;
          } else {
            map.set(label, {
              label,
              tokens: entryTokens,
              ...(addChars !== undefined ? { chars: addChars } : {}),
              ...(ref?.kind !== undefined ? { refKind: ref.kind } : {}),
              ...(ref?.source !== undefined ? { refSource: ref.source } : {}),
              ...(ref?.toolName !== undefined ? { toolName: ref.toolName } : {}),
            });
          }
        }
        names.set(bucket.id, map);
      }
    }
  } else {
    applyLegacyPrompt(rows, names, usage, skills);
  }
  if (rows.skills > 0 && (names.get("skills")?.size ?? 0) === 0 && skills.length > 0) {
    const split = skillSplit(rows.skills, skills);
    if (split.count > 0) {
      names.set("skills", new Map(split.names.map((entry) => [entry.label, entry])));
      counts.skills = Math.max(counts.skills ?? 0, split.count);
    }
  }
  const normalizedNames = {};
  for (const key of FIXED_CONTEXT_ROW_KEYS) {
    const map = names.get(key);
    if (map === undefined || map.size === 0) continue;
    normalizedNames[key] = sortedNames(map);
  }
  const promptSource = usage.prompt?.source === "live" ? "live" : "estimated";
  const window = normalizeWindow(usage.window);
  const cache = normalizeCache(usage.cache);
  const mediaRaw =
    usage.media !== null && typeof usage.media === "object" ? usage.media : undefined;
  const media =
    mediaRaw === undefined
      ? undefined
      : {
          count: finiteNonNegative(mediaRaw.count),
          bytes: finiteNonNegative(mediaRaw.bytes),
        };
  const stepsDetail = normalizeSteps(usage.steps);
  return {
    agent: sample.agent,
    directory: sample.directory,
    sessionID: sample.sessionID,
    steps: sample.steps,
    promptSource,
    rows,
    names: normalizedNames,
    counts,
    ...(window !== undefined ? { window } : {}),
    ...(cache !== undefined ? { cache } : {}),
    ...(media !== undefined && (media.count > 0 || media.bytes > 0) ? { media } : {}),
    ...(stepsDetail !== undefined && stepsDetail.length > 0 ? { stepsDetail } : {}),
    ...(typeof usage.throughSeq === "number"
      ? { throughSeq: finiteNonNegative(usage.throughSeq) }
      : {}),
    ...(typeof usage.compacted === "boolean" ? { compacted: usage.compacted } : {}),
    ...(typeof usage.compactionCount === "number"
      ? { compactionCount: finiteNonNegative(usage.compactionCount) }
      : {}),
    ...(typeof usage.estimatedTotal === "number"
      ? { estimatedTotal: finiteNonNegative(usage.estimatedTotal) }
      : {}),
  };
}
/** Ratio of reused cached prompt tokens in the current host snapshot. */
export function contextCacheHitOf(measurement) {
  const cache = measurement.cache?.session ?? measurement.cache?.last;
  if (cache === undefined) return undefined;
  const prompt = cache.input + cache.cacheRead + cache.cacheWrite;
  return prompt > 0 ? cache.cacheRead / prompt : undefined;
}
/** Aggregate the setup categories across several agent/project samples. */
export function aggregateFixedContext(measurements, totalSteps) {
  const period = ZERO_ROWS();
  const items = new Map();
  const counts = [];
  let coveredSteps = 0;
  let perRequestTotal = 0;
  let estimated = false;
  let window;
  let leadSteps = -1;
  for (const measurement of measurements) {
    coveredSteps += measurement.steps;
    if (measurement.promptSource !== "live") estimated = true;
    if (
      measurement.window !== undefined &&
      (window === undefined || measurement.steps > leadSteps)
    ) {
      window = measurement.window;
      leadSteps = measurement.steps;
    }
    const rowTotal = CONTEXT_SETUP_KEYS.reduce((sum, key) => sum + measurement.rows[key], 0);
    perRequestTotal += rowTotal * measurement.steps;
    for (const key of CONTEXT_SETUP_KEYS) period[key] += measurement.rows[key] * measurement.steps;
    for (const key of CONTEXT_SETUP_KEYS) {
      const own = measurement.names[key];
      if (own !== undefined) {
        const map = items.get(key) ?? new Map();
        for (const entry of own) {
          const existing = map.get(entry.label);
          const add = entry.tokens * measurement.steps;
          if (existing !== undefined) existing.tokens += add;
          else map.set(entry.label, { ...entry, tokens: add });
        }
        items.set(key, map);
      }
      if (measurement.counts[key] !== undefined) {
        const entry = {};
        entry[key] = measurement.counts[key];
        counts.push(entry);
      }
    }
  }
  const inPeriod = CONTEXT_SETUP_KEYS.reduce((sum, key) => sum + period[key], 0);
  const leadCounts = counts.reduce((best, current) => {
    for (const key of FIXED_CONTEXT_ROW_KEYS) {
      const value = current[key];
      if (value !== undefined && (best[key] === undefined || value > best[key])) best[key] = value;
    }
    return best;
  }, {});
  const rows = CONTEXT_SETUP_KEYS.map((key) => {
    const allNames = sortedNames(items.get(key) ?? new Map());
    const names = allNames.slice(0, 3);
    const baseCount = leadCounts[key];
    const count = baseCount === undefined ? undefined : Math.max(baseCount, allNames.length);
    const more =
      count !== undefined
        ? Math.max(0, count - names.length)
        : Math.max(0, allNames.length - names.length);
    return {
      key,
      name: FIXED_CONTEXT_ROW_NAMES[key],
      ...(count !== undefined ? { count } : {}),
      ...(more > 0 ? { more } : {}),
      perRequest: coveredSteps > 0 ? period[key] / coveredSteps : 0,
      inPeriod: period[key],
      share: inPeriod > 0 ? period[key] / inPeriod : 0,
      names,
      allNames,
    };
  })
    .filter((row) => row.inPeriod > 0)
    .sort(
      (a, b) =>
        b.inPeriod - a.inPeriod ||
        CONTEXT_SETUP_KEYS.indexOf(a.key) - CONTEXT_SETUP_KEYS.indexOf(b.key),
    );
  return {
    rows,
    perRequest: coveredSteps > 0 ? perRequestTotal / coveredSteps : 0,
    inPeriod,
    agents: measurements.length,
    coveredSteps,
    totalSteps,
    estimated,
    ...(window !== undefined ? { window } : {}),
  };
}
export function fixedContextRowExplanation(key) {
  return ROW_EXPLANATION[key] ?? "";
}
export function fixedContextCategoryTone(key) {
  return CATEGORY_TONE[key];
}
const ROW_EXPLANATION = {
  shell: "实时上下文中的 Shell 工具输出与命令",
  reasoning: "保留在实时上下文中的模型思考（隐藏的推理块）",
  files: "保留在实时上下文中的文件读取、编辑与其他工具输出",
  compaction: "压缩生成的检查点摘要",
  chat: "保留在实时上下文中的用户与助手消息",
  media: "附加到会话的图片与媒体部分",
  codemode: "保留在实时上下文中的 Code Mode 指令与结果",
  agents: "保留在实时上下文中的子代理结果",
  notices: "注入到对话中的系统通知",
  cm_catalog: "提供给代理的工具定义与 Schema",
  skills: "向代理声明的技能目录，以及加载进上下文的技能内容",
  mcp: "每次请求都携带的 MCP 服务器指引",
  baseline: "OpenCode 编写的基础系统提示",
  agents_global: "每次请求都携带的全局 AGENTS.md 指令",
  agents_local: "每次请求都携带的项目 AGENTS.md 指令",
};
function itemsTable(items, width, mode, coveredSteps, inPeriod, mark) {
  if (items.length === 0)
    return [{ text: truncate("该行暂无主机报告的条目明细", width), tone: "muted" }];
  const columns = [
    { header: "条目", width: 20, max: 56, cell: (row) => row.item },
    {
      header: mode === "live" ? "Token" : "每次请求",
      width: 11,
      align: "right",
      cell: (row) => row.primary,
    },
    { header: "期间内", width: 10, align: "right", priority: 1, cell: (row) => row.secondary },
    { header: "占比", width: 7, align: "right", priority: 2, cell: (row) => row.share },
    { header: "引用", width: 8, max: 14, priority: 3, cell: (row) => row.ref },
  ];
  const total = items.reduce((sum, item) => sum + item.tokens, 0);
  const lines = [];
  const fitted = fitRichTable(columns, width);
  if (fitted.length === 0) return [{ text: truncate("宽度不足以显示表格", width), tone: "muted" }];
  lines.push({
    text: formatTableRow(
      fitted.map((column) => column.header),
      fitted.map((column) => column.width),
      fitted.map((column) => column.align),
    ),
    tone: "accent",
  });
  for (const item of items.slice(0, 120)) {
    const perRequest = coveredSteps > 0 ? item.tokens / coveredSteps : item.tokens;
    const view = {
      item: item.label,
      primary:
        mode === "live"
          ? `${formatTokens(item.tokens)}${mark}`
          : `${formatTokens(perRequest)}${mark}`,
      secondary: mode === "live" ? "–" : `${formatTokens(item.tokens)}${mark}`,
      share: formatPercent(
        inPeriod > 0 ? item.tokens / inPeriod : total > 0 ? item.tokens / total : undefined,
        1,
      ),
      ref: [item.refKind, item.toolName ?? item.refSource]
        .filter((value) => value !== undefined && value !== "")
        .join(" "),
    };
    lines.push(richLine(richTableRow(fitted, view)));
  }
  if (items.length > 120)
    lines.push({
      text: truncate(`… 还有 ${count(items.length - 120, "个条目")}`, width),
      tone: "muted",
    });
  return lines;
}
export function fixedContextRowDetailLines(state, rowKey, width) {
  const lines = [
    { text: truncate(`上下文 · ${FIXED_CONTEXT_ROW_NAMES[rowKey]}`, width), tone: "accent" },
  ];
  const push = (text, tone = "muted") => {
    lines.push({ text: truncate(text, width), tone });
  };
  push(ROW_EXPLANATION[rowKey] ?? "");
  if (CONTEXT_SESSION_KEYS.includes(rowKey)) {
    const session = state.sessionMeasurement;
    if (session === undefined) {
      push(state.loading ? "正在测量实时上下文快照…" : "本会话暂无实时上下文快照");
      return lines;
    }
    const measured =
      session.window?.measured ??
      CONTEXT_SESSION_KEYS.reduce((sum, key) => sum + session.rows[key], 0);
    const tokens = session.rows[rowKey] ?? 0;
    const names = session.names[rowKey] ?? [];
    const bucketCount = session.counts[rowKey] ?? names.length;
    push(
      `${formatTokens(tokens)} Token · 占实时上下文 ${formatPercent(measured > 0 ? tokens / measured : undefined, 1)}${bucketCount > 0 ? ` · ${count(bucketCount, "个条目")}` : ""}`,
    );
    if (session.promptSource !== "live") push("主机报告的是估算的提示构成（≈）");
    if (session.throughSeq !== undefined) push(`测量覆盖至步骤序号 #${session.throughSeq}`);
    if (rowKey === "media" && session.media !== undefined) {
      push(
        `${formatCount(session.media.count)} 个媒体部分 · ${(session.media.bytes / 1024).toFixed(1)} KB（主机报告）`,
      );
    }
    if (names.length === 0) {
      push("主机报告了该类别的 Token 数，但没有条目标签");
      return lines;
    }
    push("条目为主机按类别给出的前列项；Token 按实时上下文中的报告值计");
    lines.push(
      ...itemsTable(names, width, "live", 1, tokens, session.promptSource === "live" ? "" : "≈"),
    );
    return lines;
  }
  if (state.measurements.length === 0) {
    if (state.loading) push("正在测量本期间的固定上下文…");
    else if (state.error !== undefined && state.error !== "")
      push(`固定上下文不可用：${state.error}`, "warning");
    else if (state.unavailable) push("当前版本的 OpenCode 不支持此功能");
    else {
      const session = state.sessionMeasurement;
      if (session !== undefined) {
        const tokens = session.rows[rowKey] ?? 0;
        const names = session.names[rowKey] ?? [];
        const measured =
          session.window?.measured ??
          FIXED_CONTEXT_ROW_KEYS.reduce((sum, key) => sum + session.rows[key], 0);
        push(
          `${formatTokens(tokens)} Token/次请求 · 占实时上下文 ${formatPercent(measured > 0 ? tokens / measured : undefined, 1)}`,
        );
        lines.push(
          ...itemsTable(
            names,
            width,
            "live",
            1,
            tokens,
            session.promptSource === "live" ? "" : "≈",
          ),
        );
        return lines;
      }
      push("本期间暂无固定上下文样本");
      return lines;
    }
    return lines;
  }
  const table = aggregateFixedContext(state.measurements, state.totalSteps);
  const row = table.rows.find((entry) => entry.key === rowKey);
  const growth = state.growth?.find((entry) => entry.category === rowKey);
  if (row === undefined && growth === undefined) {
    push(state.loading ? "正在测量本期间的固定上下文…" : "测得的样本中没有这一行的数据");
    return lines;
  }
  const mark = table.estimated ? "≈" : "";
  push(
    `${formatTokens(row?.perRequest ?? 0)}${mark}/次请求 · 期间内 ${formatTokens((row?.inPeriod ?? 0) + (growth?.entered ?? 0))}${mark} · 占启动前缀 ${formatPercent(row?.share, 0)}${row?.count !== undefined ? ` · ${count(row.count, "个条目")}` : ""}`,
  );
  push(
    `基于 ${count(table.agents, "个代理")} 测量，覆盖本时间范围 ${formatPercent(table.totalSteps > 0 ? table.coveredSteps / table.totalSteps : 0, 0)} 的步骤`,
  );
  if (state.loading) push("刷新中…");
  if (state.error !== undefined && state.error !== "")
    push(`部分样本失败：${state.error}`, "warning");
  if (growth !== undefined && (growth.entered > 0 || growth.reread > 0)) {
    push(
      `期间内新增 ≈${formatTokens(growth.entered)} · 后续重读 ≈${formatTokens(growth.reread)}（${count(growth.count, "个条目")}）`,
    );
  }
  push("期间内 = 固定每请求量 × 覆盖步数；固定项随每次请求发送（多为缓存读取）");
  if ((row?.allNames.length ?? 0) === 0) {
    push("该行暂无主机报告的条目名称");
    return lines;
  }
  lines.push(...itemsTable(row.allNames, width, "setup", table.coveredSteps, row.inPeriod, mark));
  return lines;
}
function contextRowsFromLive(session, growth, setupRows, table) {
  const measured =
    session.window?.measured ??
    FIXED_CONTEXT_ROW_KEYS.reduce((sum, key) => sum + session.rows[key], 0);
  const rows = [];
  for (const key of CONTEXT_SESSION_KEYS) {
    const live = session.rows[key] ?? 0;
    const entry = growth.get(key);
    const grew = entry?.entered ?? 0;
    const reread = entry?.reread ?? 0;
    if (live <= 0 && grew <= 0 && reread <= 0) continue;
    rows.push({
      row: key,
      group: "session",
      view: {
        key,
        name: FIXED_CONTEXT_ROW_NAMES[key],
        tone: CATEGORY_TONE[key],
        perRequest: live > 0 ? formatTokens(live) : "–",
        inPeriod: grew > 0 ? `≈${formatTokens(grew)}` : "–",
        reread: reread > 0 ? `≈${formatTokens(reread)}` : "–",
        share: measured > 0 && live > 0 ? live / measured : undefined,
        shareText: formatPercent(measured > 0 && live > 0 ? live / measured : undefined, 0),
      },
    });
  }
  const setupKeys = new Set([
    ...setupRows.keys(),
    ...CONTEXT_SETUP_KEYS.filter(
      (key) =>
        (session.rows[key] ?? 0) > 0 ||
        (growth.get(key)?.entered ?? 0) > 0 ||
        (growth.get(key)?.reread ?? 0) > 0,
    ),
  ]);
  for (const key of CONTEXT_SETUP_KEYS) {
    if (!setupKeys.has(key)) continue;
    const entry = setupRows.get(key);
    const live = session.rows[key] ?? 0;
    const growthEntry = growth.get(key);
    const grew = growthEntry?.entered ?? 0;
    const reread = growthEntry?.reread ?? 0;
    const perRequest = entry !== undefined ? entry.perRequest : live;
    const inPeriod = (entry?.inPeriod ?? 0) + grew;
    const estimated =
      entry !== undefined ? table?.estimated === true : session.promptSource !== "live";
    const valueMark = estimated ? "≈" : "";
    rows.push({
      row: key,
      group: "setup",
      view: {
        key,
        name: FIXED_CONTEXT_ROW_NAMES[key],
        tone: CATEGORY_TONE[key],
        perRequest: perRequest > 0 ? `${valueMark}${formatTokens(perRequest)}` : "–",
        inPeriod:
          inPeriod > 0 ? `${grew > 0 || estimated ? "≈" : ""}${formatTokens(inPeriod)}` : "–",
        reread: reread > 0 ? `≈${formatTokens(reread)}` : "–",
        share: measured > 0 ? perRequest / measured : entry?.share,
        shareText: formatPercent(measured > 0 ? perRequest / measured : entry?.share, 0),
      },
    });
  }
  return rows;
}
/** Format the merged Context section: live host composition + range setup + growth/re-read. */
export function fixedContextLines(state, width) {
  const lines = [{ text: truncate("上下文", width), tone: "accent" }];
  const push = (text, tone = "muted") => {
    lines.push({ text: truncate(text, width), tone });
  };
  const { measurements, sessionMeasurement: session } = state;
  if (session === undefined && measurements.length === 0) {
    if (state.loading) push("测量中…");
    else if (state.totalSteps === 0) push("本期间没有步骤");
    else if (state.error !== undefined && state.error !== "")
      push(`固定上下文不可用：${state.error}`, "warning");
    else if (state.unavailable) push("当前版本的 OpenCode 不支持此功能");
    else push("无法测量固定上下文");
    return lines;
  }
  const growthMap = new Map();
  for (const entry of state.growth ?? []) {
    const current = growthMap.get(entry.category);
    if (current === undefined) growthMap.set(entry.category, { ...entry });
    else {
      current.count += entry.count;
      current.entered += entry.entered;
      current.reread += entry.reread;
    }
  }
  const table =
    measurements.length > 0
      ? aggregateFixedContext(measurements, state.totalSteps)
      : session !== undefined
        ? aggregateFixedContext([session], state.totalSteps || session.steps || 1)
        : undefined;
  const measured =
    session !== undefined
      ? (session.window?.measured ??
        FIXED_CONTEXT_ROW_KEYS.reduce((sum, key) => sum + session.rows[key], 0))
      : undefined;
  const limit = session?.window?.limit;
  if (session !== undefined) {
    const cacheHit = contextCacheHitOf(session);
    const percent = limit !== undefined && limit > 0 ? (measured ?? 0) / limit : undefined;
    lines.push(
      richLine(
        truncateRich(
          [
            part(formatPercent(percent, 0), "base"),
            part(
              ` · ${formatTokens(measured ?? 0)}${limit !== undefined && limit > 0 ? ` / ${formatTokens(limit)}` : ""}`,
              "muted",
            ),
            ...(cacheHit !== undefined
              ? [
                  part(
                    ` · 缓存命中 ${formatPercent(cacheHit, 2)}`,
                    cacheHit >= 0.85 ? "success" : "warning",
                  ),
                ]
              : []),
          ],
          width,
        ),
      ),
    );
    const segments = FIXED_CONTEXT_ROW_KEYS.map((key) => ({
      value: session.rows[key] ?? 0,
      tone: CATEGORY_TONE[key],
    })).filter((segment) => segment.value > 0);
    const capacity = limit !== undefined && limit > 0 ? limit : (measured ?? 0);
    const unused = Math.max(0, capacity - (measured ?? 0));
    if (unused > 0 && segments.length > 0)
      segments.push({ value: unused, tone: "muted", char: "░" });
    lines.push(
      richLine(
        stackedBar(segments, Math.max(8, Math.min(48, width - 2)), {
          track: segments.length === 0,
        }),
      ),
    );
    const metaItems = [];
    if (session.window?.compactionTrigger !== undefined)
      metaItems.push([part(`压缩阈值 ${formatTokens(session.window.compactionTrigger)}`, "muted")]);
    if (session.window?.reserve !== undefined)
      metaItems.push([part(`预留 ${formatTokens(session.window.reserve)}`, "muted")]);
    if (session.compactionCount !== undefined || session.compacted !== undefined) {
      metaItems.push([part(`已压缩 ${formatCount(session.compactionCount ?? 0)} 次`, "muted")]);
    }
    if (
      session.estimatedTotal !== undefined &&
      Math.abs(session.estimatedTotal - (measured ?? 0)) > 1
    ) {
      metaItems.push([part(`≈ 合计 ${formatTokens(session.estimatedTotal)}`, "muted")]);
    }
    if (session.window?.lastOutput !== undefined || session.window?.lastReasoning !== undefined) {
      metaItems.push([
        part(
          `上次输出 ${formatTokens(session.window.lastOutput ?? 0)} / 思考 ${formatTokens(session.window.lastReasoning ?? 0)}`,
          "muted",
        ),
      ]);
    }
    if (session.throughSeq !== undefined)
      metaItems.push([part(`覆盖至 #${session.throughSeq}`, "muted")]);
    if (session.cache?.misses !== undefined)
      metaItems.push([part(`缓存未命中 ${formatCount(session.cache.misses)}`, "muted")]);
    if (session.media !== undefined)
      metaItems.push([
        part(
          `媒体 ${formatCount(session.media.count)} 个 · ${(session.media.bytes / 1024).toFixed(1)} KB`,
          "muted",
        ),
      ]);
    if (session.window?.model !== undefined) metaItems.push([part(session.window.model, "muted")]);
    if (metaItems.length > 0) lines.push(...packParts(metaItems, width));
  }
  if (state.loading) push("刷新中…");
  if (state.error !== undefined && state.error !== "")
    push(`部分样本失败：${state.error}`, "warning");
  if (state.unavailable && measurements.length === 0 && session === undefined)
    push("当前版本的 OpenCode 不支持此功能", "warning");
  if (state.growthTruncated === true) push("本时间范围的注入/重读归因已被截断", "warning");
  // Context composition table.
  if (session !== undefined) {
    const viewRows = contextRowsFromLive(
      session,
      growthMap,
      new Map((table?.rows ?? []).map((row) => [row.key, row])),
      table,
    );
    if (viewRows.length > 0) {
      const columns = [
        {
          header: "部分",
          width: 16,
          max: 28,
          cell: (row) => ({
            text: row.name,
            parts: [part("■ ", row.tone), part(row.name, "base")],
          }),
        },
        {
          header: "每请求",
          width: 8,
          max: 10,
          align: "right",
          priority: 1,
          cell: (row) => row.perRequest,
        },
        {
          header: "期间内",
          width: 9,
          max: 11,
          align: "right",
          priority: 2,
          cell: (row) => row.inPeriod,
        },
        {
          header: "重读",
          width: 9,
          max: 11,
          align: "right",
          priority: 3,
          cell: (row) => row.reread,
        },
        {
          header: "占比",
          width: 12,
          max: 14,
          align: "right",
          priority: 4,
          cell: (row, column) => {
            const barWidth = Math.max(1, column - row.shareText.length - 1);
            const tone = row.tone === "muted" || row.tone === "base" ? "accent" : row.tone;
            const parts = [
              ...meterBar(row.share, barWidth, tone),
              part(` ${row.shareText}`, "base"),
            ];
            return { text: textOf(parts), parts };
          },
        },
      ];
      const fitted = fitRichTable(columns, width);
      if (fitted.length === 0) {
        push("宽度不足以显示表格");
      } else {
        lines.push({
          text: formatTableRow(
            fitted.map((column) => column.header),
            fitted.map((column) => column.width),
            fitted.map((column) => column.align),
          ),
          tone: "accent",
        });
        let lastGroup;
        for (const entry of viewRows) {
          if (entry.group === "setup" && lastGroup !== "setup") {
            lines.push(richLine([part("启动前缀与规则", "muted")]));
          }
          lastGroup = entry.group;
          lines.push(
            richLine(richTableRow(fitted, entry.view), {
              tone: "base",
              row: { kind: "fixedContextRow", value: entry.row },
            }),
          );
        }
      }
    }
  } else if (table !== undefined && table.rows.length > 0) {
    const rows = table.rows.map((row) => ({
      row,
      view: {
        key: row.key,
        name: row.name,
        tone: CATEGORY_TONE[row.key],
        perRequest: `${table.estimated ? "≈" : ""}${formatTokens(row.perRequest)}`,
        inPeriod: `${table.estimated ? "≈" : ""}${formatTokens(row.inPeriod + (growthMap.get(row.key)?.entered ?? 0))}`,
        reread:
          (growthMap.get(row.key)?.reread ?? 0) > 0
            ? `≈${formatTokens(growthMap.get(row.key).reread)}`
            : "–",
        share: row.share,
        shareText: formatPercent(row.share, 0),
      },
    }));
    const columns = [
      {
        header: "部分",
        width: 16,
        max: 28,
        cell: (row) => ({ text: row.name, parts: [part("■ ", row.tone), part(row.name, "base")] }),
      },
      {
        header: "每请求",
        width: 8,
        max: 10,
        align: "right",
        priority: 1,
        cell: (row) => row.perRequest,
      },
      {
        header: "期间内",
        width: 9,
        max: 11,
        align: "right",
        priority: 2,
        cell: (row) => row.inPeriod,
      },
      {
        header: "重读",
        width: 9,
        max: 11,
        align: "right",
        priority: 3,
        cell: (row) => row.reread,
      },
      {
        header: "占比",
        width: 8,
        max: 10,
        align: "right",
        priority: 4,
        cell: (row) => row.shareText,
      },
    ];
    const fitted = fitRichTable(columns, width);
    if (fitted.length > 0) {
      lines.push({
        text: formatTableRow(
          fitted.map((column) => column.header),
          fitted.map((column) => column.width),
          fitted.map((column) => column.align),
        ),
        tone: "accent",
      });
      for (const entry of rows) {
        lines.push(
          richLine(richTableRow(fitted, entry.view), {
            tone: "base",
            row: { kind: "fixedContextRow", value: entry.row.key },
          }),
        );
      }
    }
  }
  if (session?.stepsDetail !== undefined && session.stepsDetail.length > 1) {
    const steps = session.stepsDetail;
    const positive = steps.map((step) => Math.max(0, step.delta));
    const maxDelta = Math.max(...positive);
    const useDelta = maxDelta > 0;
    const columns = steps.map((step, index) => {
      const total = useDelta ? positive[index] : Math.max(0, step.prompt);
      const tone = step.primary !== undefined ? CATEGORY_TONE[step.primary] : "accent";
      return { total, segments: [{ value: total, tone }] };
    });
    const chart = chartColumns(columns, { width, height: 2 });
    if (chart.lines.length > 0) {
      lines.push({ text: "", tone: "muted" });
      lines.push(
        richLine(
          truncateRich(
            [
              part("逐时新增", "accent"),
              part(
                ` · ${count(steps.length, "步")}${useDelta && maxDelta > 0 ? ` · 峰值 +${formatTokens(maxDelta)}` : ""}`,
                "muted",
              ),
            ],
            width,
          ),
        ),
      );
      lines.push(...chart.lines);
      const first = steps[0].seq;
      const last = steps[steps.length - 1].seq;
      lines.push(
        ...chartAxis(
          chart.layout,
          [
            { index: 0, text: first !== undefined ? `#${first}` : "#1" },
            ...(steps.length > 2
              ? [
                  {
                    index: Math.floor(steps.length / 2),
                    text:
                      steps[Math.floor(steps.length / 2)].seq !== undefined
                        ? `#${steps[Math.floor(steps.length / 2)].seq}`
                        : "",
                  },
                ]
              : []),
            { index: steps.length - 1, text: last !== undefined ? `#${last}` : `#${steps.length}` },
          ],
          width,
        ),
      );
    }
  }
  if (table !== undefined && measurements.length > 0) {
    lines.push({ text: "", tone: "muted" });
    push(
      `启动前缀与规则基于 ${count(table.agents, "个代理")} 测量，覆盖本时间范围 ${formatPercent(table.totalSteps > 0 ? table.coveredSteps / table.totalSteps : 0, 0)} 的步骤`,
    );
    push(
      `你的消息发出前，每次请求约携带 ≈ ${formatTokens(table.perRequest)} Token${table.estimated ? "（估算）" : ""}`,
    );
    if (session === undefined && table.window !== undefined && table.window.limit > 0) {
      const trigger =
        table.window.compactionTrigger !== undefined
          ? ` · 压缩阈值 ${formatTokens(table.window.compactionTrigger)}`
          : "";
      push(
        `上下文窗口 ${formatTokens(table.window.measured)} / ${formatTokens(table.window.limit)}${trigger}`,
      );
    }
  }
  if (state.growth !== undefined && state.growth.length > 0) {
    push(
      "期间内 ≈ = 步骤间新增（按条目大小分摊）；重读 ≈ = 后续步骤重发的部分；启动前缀 = 固定前缀 × 步数",
    );
  }
  if (table?.estimated === true || session?.promptSource === "estimated") {
    push("≈ 主机报告的是估算的提示构成，或启动前缀按权重分摊");
  }
  if (state.loading) push("测量中…");
  if (state.error !== undefined && state.error !== "" && measurements.length > 0)
    push(`部分样本失败：${state.error}`, "warning");
  if ((table?.rows.length ?? 0) === 0 && session === undefined)
    push("样本中没有主机报告的固定上下文");
  return lines;
}
//# sourceMappingURL=fixed-context.js.map
