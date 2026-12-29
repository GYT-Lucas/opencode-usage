/**
 * Pure turn accounting shared by the TUI line, the server recorder and the
 * stats engine.
 *
 * Everything here operates on structural shapes that mirror the session
 * messages published by OpenCode, so the logic stays testable without a host
 * runtime.
 */
/** Message types that open a turn: a run of assistants belongs to the last one. */
export const PROMPT_BOUNDARIES = new Set(["user", "synthetic", "system"]);
/**
 * Split a transcript into turns. A turn is a run of assistant steps opened by
 * a prompt boundary (`user`, `synthetic`, `system`). Idle notices, info
 * messages, compactions and shell entries keep the current turn open so a
 * single execution is never split in two.
 */
export function transcriptSegments(messages) {
  const segments = [];
  let current = [];
  let prompt;
  for (const message of messages) {
    if (message.type === "assistant") {
      current.push(message);
      continue;
    }
    if (!PROMPT_BOUNDARIES.has(message.type)) continue;
    if (current.length > 0) {
      segments.push({ assistants: current, prompt });
      current = [];
    }
    prompt = message;
  }
  if (current.length > 0) segments.push({ assistants: current, prompt });
  return segments;
}
/**
 * The last `count` segments, found by walking the transcript backwards. The
 * live line only needs the turn that just ended and the one before it, and a
 * long session holds tens of thousands of messages: the tail walk stops as
 * soon as it has them, instead of building a segment for every turn.
 */
export function transcriptTail(messages, count) {
  const segments = [];
  let current = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.type === "assistant") {
      current.unshift(message);
      continue;
    }
    if (!PROMPT_BOUNDARIES.has(message.type)) continue;
    if (current.length === 0) continue;
    // The boundary closes the run collected after it.
    segments.unshift({ assistants: current, prompt: message });
    if (segments.length >= count) return segments;
    current = [];
  }
  // A leading run with no prompt before it is a segment of its own.
  if (current.length > 0 && segments.length < count)
    segments.unshift({ assistants: current, prompt: undefined });
  return segments;
}
/**
 * A token count or a timestamp read from a host message: `undefined` for a
 * timestamp that is not a finite number, zero for a count that is not. The
 * recorder applies the same rule before SQLite; doing it here keeps the live
 * line on the same footing when a payload is malformed.
 */
function countOf(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
function amountOf(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
}
function stampOf(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
export function tokenCounts(message) {
  const tokens = message.tokens;
  return {
    input: countOf(tokens?.input),
    output: countOf(tokens?.output),
    reasoning: countOf(tokens?.reasoning),
    read: countOf(tokens?.cache?.read),
    write: countOf(tokens?.cache?.write),
  };
}
export function totalize(steps) {
  const totals = {
    input: 0,
    cached: 0,
    output: 0,
    reasoning: 0,
    cacheWrite: 0,
    cost: 0,
    listCost: 0,
    steps: steps.length,
  };
  for (const step of steps) {
    const counts = tokenCounts(step);
    totals.input += counts.input;
    totals.cached += counts.read;
    totals.output += counts.output;
    totals.reasoning += counts.reasoning;
    totals.cacheWrite += counts.write;
    totals.cost += amountOf(step.cost);
    totals.listCost += amountOf(step.listCost);
  }
  return totals;
}
/**
 * The identity of a model reference: the provider it runs through, the model
 * and its variant. Two steps with the same key ran the same thing the same way,
 * which is what `modelChanged` compares.
 */
export function identityKey(model) {
  if (!model) return undefined;
  return `${model.providerID}/${model.id}${model.variant ? `#${model.variant}` : ""}`;
}
export function cacheRead(message) {
  return countOf(message?.tokens?.cache?.read);
}
export function stepCreated(message) {
  return stampOf(message?.time?.created);
}
export function stepEnd(message) {
  const time = message?.time;
  if (!time) return undefined;
  return stampOf(time.completed) ?? stampOf(time.streamed) ?? stampOf(time.created);
}
/**
 * Cache reuse loss against a reference step, mirroring OpenCode's own
 * `turn-usage` heuristic: only comparable when the model is identical, and
 * OpenAI's API reports small reads that are not worth flagging.
 */
export function cacheDrop(reference, current, scope = "provider") {
  if (!reference) return undefined;
  const before = reference.model;
  const after = current.model;
  if (!before || !after) return undefined;
  if (scope === "provider" && before.providerID !== after.providerID) return undefined;
  if (before.id !== after.id || (before.variant ?? "") !== (after.variant ?? "")) {
    return undefined;
  }
  const drop = cacheRead(reference) - cacheRead(current);
  if (isNoiseDrop(after.providerID, drop)) return undefined;
  return drop > 0 ? drop : undefined;
}
/**
 * Milliseconds the prompt cache sat idle before the next request: the previous
 * step's last provider activity to the next step's request.
 *
 * `stepEnd` is not the right start for this measurement: OpenCode stamps a
 * step's completion after its tools have run, so a long tool call would read as
 * a near-zero idle gap and hide the expiry it caused.
 */
export function stepGap(reference, current) {
  const ended = stepLastActivity(reference);
  const started = stepCreated(current);
  if (ended === undefined || started === undefined) return undefined;
  return Math.max(0, started - ended);
}
/** The moment the provider last saw a step: its final streamed token. */
function stepLastActivity(message) {
  const time = message?.time;
  if (!time) return undefined;
  return stampOf(time.streamed) ?? stampOf(time.completed) ?? stampOf(time.created);
}
/**
 * Streaming duration of a step: request start to the last streamed chunk. The
 * host's `streamed` stamp marks the end of streaming, so this is the window a
 * generation rate belongs to — not a time to first token, which the session
 * messages do not record.
 */
export function stepStreamMs(message) {
  const created = stampOf(message.time?.created);
  const streamed = stampOf(message.time?.streamed);
  if (created === undefined || streamed === undefined || streamed <= created) return undefined;
  return streamed - created;
}
/**
 * Tokens produced per second over a window. For a step the window is the
 * streaming one: request start to the last streamed chunk (`created` →
 * `streamed`) — `completed` marks the end of the step, which for a tool-call
 * step happens after the tool calls were handled. Returns undefined when the
 * window or the produced tokens are unknown. Single definition, shared by the
 * recorder (which stores it per step) and the latency view.
 */
export function tokensPerSecond(produced, from, to) {
  if (
    from === undefined ||
    to === undefined ||
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    to <= from
  )
    return undefined;
  if (!Number.isFinite(produced) || produced <= 0) return undefined;
  return (produced / (to - from)) * 1000;
}
/**
 * Output-plus-reasoning tokens per second of a step over its decode window:
 * from the first streamed token to the end of the body. This is OpenCode's
 * definition, so the value matches the TUI and Desktop; a step recorded before
 * `firstToken` existed falls back to the request dispatch, as the host does.
 */
export function stepTps(message) {
  const counts = tokenCounts(message);
  return tokensPerSecond(
    counts.output + counts.reasoning,
    message.time?.firstToken ?? message.time?.created,
    message.time?.streamed,
  );
}
/**
 * Output-plus-reasoning tokens per second over the whole request: from request
 * dispatch to the end of the body. It includes TTFT and is the conservative
 * rate, shown as `rtps` beside `tps`.
 */
export function stepRequestTps(message) {
  const counts = tokenCounts(message);
  return tokensPerSecond(
    counts.output + counts.reasoning,
    message.time?.created,
    message.time?.streamed,
  );
}
/** Milliseconds from request dispatch to the first streamed token. */
export function stepTtft(message) {
  const created = message.time?.created;
  const firstToken = message.time?.firstToken;
  if (created === undefined || firstToken === undefined) return undefined;
  if (!Number.isFinite(created) || !Number.isFinite(firstToken)) return undefined;
  return Math.max(0, firstToken - created);
}
const DROP_EXEMPT_PROVIDERS = new Set(["openai"]);
/**
 * True when a step has final numbers. A step that is still streaming reports
 * partial tokens (usually zero) and no cache read yet, so reading it would
 * render an empty line and invent a cache-expiry warning against it.
 */
export function isSettledStep(message) {
  if (message.time?.completed !== undefined) return true;
  return message.finish !== undefined && message.finish !== null;
}
/**
 * Compute the stats of the most recent turn in a transcript, including the
 * comparison against the previous turn (a provider or model switch, and cache
 * reuse).
 *
 * Returns undefined while the newest turn is still being generated: the line
 * appears when a turn ends, never with the zeroes of an in-flight response.
 */
export function computeTurn(messages, session) {
  const segments = transcriptTail(messages, 2);
  const last = segments[segments.length - 1];
  if (!last) return undefined;
  const previous = segments[segments.length - 2];
  const lastStep = last.assistants[last.assistants.length - 1];
  if (!lastStep) return undefined;
  if (!isSettledStep(lastStep)) return undefined;
  const previousStep = previous?.assistants[previous.assistants.length - 1];
  // Defensive: a step that never settled mid-turn carries no usable numbers,
  // so it is neither a cache reference nor a reuse candidate.
  const settled = last.assistants.filter(isSettledStep);
  const drops = [];
  let reference =
    previousStep !== undefined && isSettledStep(previousStep) ? previousStep : undefined;
  for (const step of settled) {
    const drop = cacheDrop(reference, step);
    if (drop !== undefined) {
      drops.push({
        messageID: step.id,
        tokens: drop,
        prevCached: cacheRead(reference),
        gapMs: stepGap(reference, step),
      });
    }
    reference = step;
  }
  const provider = lastStep.model?.providerID;
  const previousProvider = previousStep?.model?.providerID;
  const key = identityKey(lastStep.model);
  const previousKey = identityKey(previousStep?.model);
  return {
    endAt: stepEnd(lastStep),
    startAt: stepCreated(settled[0] ?? lastStep),
    promptAt: stampOf(last.prompt?.time?.created),
    promptGapMs: promptGap(last.prompt, previous?.prompt),
    providerID: provider,
    modelID: lastStep.model?.id,
    variant: lastStep.model?.variant,
    providerChanged:
      previousProvider !== undefined && provider !== undefined && previousProvider !== provider,
    modelChanged:
      previousKey !== undefined &&
      key !== undefined &&
      previousKey !== key &&
      previousProvider === provider,
    totals: totalize(settled),
    latest: totalize([lastStep]),
    session,
    drops,
    cacheDropTokens: drops.reduce((sum, drop) => sum + drop.tokens, 0),
    cacheExpired: drops.length > 0,
    steps: settled.length,
  };
}
function promptGap(current, previous) {
  const now = stampOf(current?.time?.created);
  const before = stampOf(previous?.time?.created);
  if (now === undefined || before === undefined) return undefined;
  return Math.max(0, now - before);
}
/** True when a cache drop is small enough to be provider noise. */
export function isNoiseDrop(providerID, drop) {
  if (providerID === undefined) return false;
  return DROP_EXEMPT_PROVIDERS.has(providerID) && drop >= 1024 && drop <= 2048;
}
export const DEFAULT_LABELS = {
  delta: "Δ",
  // The turn segment is unlabelled by default to keep the line short; set it
  // back to "turn" (or anything else) through `labels.turn`.
  turn: "",
  session: "会话",
  step: "步",
  steps: "步",
  input: "输入",
  cached: "缓存",
  output: "输出",
  reasoning: "推理",
  cost: "成本",
  estimate: "≈",
  cacheExpired: "缓存过期",
  providerChanged: "已切换",
  modelChanged: "模型已切换",
};
export const DEFAULT_FIELDS = {
  clock: true,
  delta: true,
  model: true,
  variant: true,
  turn: true,
  session: true,
  reasoning: false,
  // The turn's and the session's cost are on by default: what a session costs
  // is the question the tokens only half answer. A zero is left out, so a free
  // model reads as free instead of repeating `$0` on every line.
  cost: true,
  cacheExpiry: true,
};
export function formatClock(ms) {
  if (!Number.isFinite(ms)) return "--:--";
  const date = new Date(ms);
  const pad = (value) => String(value).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
export function formatDuration(ms) {
  if (!Number.isFinite(ms)) return "–";
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const days = Math.floor(totalSeconds / 86400);
  if (days > 0) return `${days}d${hours}h`;
  if (hours > 0) return `${hours}h${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m${String(seconds).padStart(2, "0")}s`;
  return `${seconds}s`;
}
export function formatTokens(value) {
  const n = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  if (n < 1_000) return String(n);
  if (n < 999_500) {
    const k = n / 1_000;
    return `${trimZeros(k.toFixed(k < 10 ? 2 : 1))}k`;
  }
  if (n < 999_500_000) {
    const m = n / 1_000_000;
    return `${trimZeros(m.toFixed(m < 10 ? 2 : 1))}M`;
  }
  return `${Math.round(n / 1_000_000)}M`;
}
function trimZeros(value) {
  return value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
}
export function formatCost(value) {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  // Four decimals is the display precision below a dollar; a real, positive
  // amount that rounds to `$0.0000` would read as free, so it is shown as a
  // bound instead. This keeps a tiny list estimate distinguishable from zero.
  if (value < 0.00005) return "<$0.0001";
  if (value < 1) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}
/**
 * Charged and estimated money as one string. A mixed total keeps both parts
 * visible so list price is never mistaken for money that was charged:
 * `$0.12 + ≈ $3.40`. Returns undefined when there is no money to show.
 */
export function formatMoney(charged, estimated, marker = "≈") {
  const paid = Number.isFinite(charged) && charged > 0 ? formatCost(charged) : undefined;
  const estimate =
    Number.isFinite(estimated) && estimated > 0
      ? `${marker.trim() === "" ? "" : `${marker.trim()} `}${formatCost(estimated)}`
      : undefined;
  if (paid !== undefined && estimate !== undefined) return `${paid} + ${estimate}`;
  return paid ?? estimate;
}
/**
 * The list-equivalent total for a compact table cell: charged money plus the
 * estimates, marked with `≈` when any part is estimated.
 */
export function formatSpend(charged, estimated, marker = "≈") {
  const paid = Number.isFinite(charged) ? Math.max(0, charged) : 0;
  const estimate = Number.isFinite(estimated) ? Math.max(0, estimated) : 0;
  if (estimate > 0) return `${marker.trim()}${formatCost(paid + estimate)}`;
  return formatCost(paid);
}
export function displayTotals(totals) {
  const prompt = totals.input + totals.cached + totals.cacheWrite;
  return {
    input: prompt - totals.cached,
    cached: totals.cached,
    cacheWrite: totals.cacheWrite,
    output: totals.output + totals.reasoning,
    reasoning: totals.reasoning,
    cost: totals.cost,
    listCost: totals.listCost,
    steps: totals.steps,
    prompt,
  };
}
/**
 * The numbers of one totals group. `cost` is passed explicitly because the two
 * callers mean different money: a turn's cost is the sum over its steps
 * whatever view its tokens follow, and money never comes from a "latest" step.
 * A charged cost of zero is left out; a list-price estimate is shown with `≈`.
 */
function totalsText(
  prefix,
  totals,
  labels,
  fields,
  stepCount = 0,
  cost = totals.cost,
  listCost = totals.listCost,
  estimates = true,
) {
  const display = displayTotals(totals);
  // The parenthesised value is the whole prompt, shown only when it differs
  // from the uncached part the label leads with.
  const input =
    display.prompt === display.input
      ? `${labels.input} ${formatTokens(display.input)}`
      : `${labels.input} ${formatTokens(display.input)} (${formatTokens(display.prompt)})`;
  const parts = [
    input,
    `${labels.cached} ${formatTokens(display.cached)}`,
    `${labels.output} ${formatTokens(display.output)}`,
  ];
  if (fields.reasoning) parts.push(`${labels.reasoning} ${formatTokens(display.reasoning)}`);
  const money = fields.cost
    ? formatMoney(cost, estimates ? listCost : 0, labels.estimate)
    : undefined;
  if (money !== undefined) parts.push(`${labels.cost} ${money}`);
  // An empty label (the default for the turn) leaves the numbers unlabelled; a
  // multi-step turn still says how many requests it took.
  const steps = stepCount > 1 ? `${stepCount} ${stepCount === 1 ? labels.step : labels.steps}` : "";
  const head = [prefix, steps].filter((piece) => piece !== "").join(" ");
  const numbers = parts.join(", ");
  if (head === "") return numbers;
  return stepCount > 1 ? `${head} · ${numbers}` : `${head} ${numbers}`;
}
/**
 * The session totals as the line's `sess` segment alone. The Desktop badge
 * shows this while a turn is running: the turn has no final numbers yet, so
 * the badge reports the session's accumulated spend and this is its tooltip.
 */
export function formatSessionLine(totals, options) {
  const labels = { ...DEFAULT_LABELS, ...options?.labels };
  const fields = { ...DEFAULT_FIELDS, ...options?.fields };
  const estimates = options?.estimates !== false;
  return totalsText(
    labels.session,
    totals,
    labels,
    fields,
    0,
    totals.cost,
    totals.listCost,
    estimates,
  );
}
/**
 * Render the telemetry line as toned segments. The caller maps tones onto
 * theme colors; `formatLine` joins the segments as plain text.
 */
export function formatLineSegments(stats, options) {
  const labels = { ...DEFAULT_LABELS, ...options?.labels };
  const fields = { ...DEFAULT_FIELDS, ...options?.fields };
  const turnTotals = options?.turnTotals ?? "latest";
  const estimates = options?.estimates !== false;
  const segments = [];
  if (fields.clock && stats.endAt !== undefined) {
    segments.push({ text: formatClock(stats.endAt), tone: "muted" });
  }
  if (fields.delta && stats.promptGapMs !== undefined) {
    segments.push({ text: `${labels.delta} ${formatDuration(stats.promptGapMs)}`, tone: "muted" });
  }
  // The turn's identity is the provider the model ran through and the model
  // itself: the same model can come from different providers, so both are
  // shown, and a provider switch is the change the line warns about.
  if (stats.providerID !== undefined) {
    let text = stats.providerID;
    if (fields.model && stats.modelID !== undefined) text += `/${stats.modelID}`;
    if (fields.variant && stats.variant) text += ` ${stats.variant}`;
    segments.push({ text, tone: stats.providerChanged ? "warning" : "base" });
    if (stats.providerChanged) segments.push({ text: labels.providerChanged, tone: "warning" });
    else if (stats.modelChanged) segments.push({ text: labels.modelChanged, tone: "muted" });
  }
  // The cache warning comes before the totals so it stays to the left of the
  // turn and session costs.
  if (fields.cacheExpiry && stats.cacheExpired) {
    const count = stats.drops.length > 1 ? `×${stats.drops.length}` : "";
    segments.push({
      text: `⚠ ${labels.cacheExpired} (−${formatTokens(stats.cacheDropTokens)}${count})`,
      tone: "warning",
    });
  }
  if (fields.turn && stats.totals.steps > 0) {
    const totals = turnTotals === "sum" ? stats.totals : stats.latest;
    // The tokens follow the view — `latest` is the context the turn ended with
    // — but money is paid per step: the turn's cost is the sum over its steps,
    // never the last step's share of it.
    segments.push({
      text: totalsText(
        labels.turn,
        totals,
        labels,
        fields,
        turnTotals === "sum" ? stats.totals.steps : stats.steps,
        stats.totals.cost,
        stats.totals.listCost,
        estimates,
      ),
      tone: "base",
    });
  }
  if (fields.session && stats.session) {
    segments.push({
      text: totalsText(
        labels.session,
        stats.session,
        labels,
        fields,
        0,
        stats.session.cost,
        stats.session.listCost,
        estimates,
      ),
      tone: "muted",
    });
  }
  return segments;
}
export function formatLine(stats, options) {
  return formatLineSegments(stats, options)
    .map((segment) => segment.text)
    .join(" · ");
}
//# sourceMappingURL=core.js.map
