import {
  CONTEXT_TOP_ITEMS,
  normalizeSkills,
  fixedContextOfSample,
  fixedContextUsageOf,
} from "../shared/lib/fixed-context.js";
const CALL_TIMEOUT_MS = 15_000;
const SKILLS_TTL_MS = 5 * 60 * 1000;
function messageOf(error) {
  if (error instanceof Error && error.message !== "") return error.message;
  if (error !== null && typeof error === "object" && "message" in error)
    return String(error.message);
  return "测量失败";
}
async function withTimeout(run, signal, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("超时")), ms);
  const abort = () => controller.abort(signal?.reason);
  if (signal !== undefined) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", abort, { once: true });
  }
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
export function createFixedContextClient(client) {
  const skillsCache = new Map();
  function contextUsage() {
    const session = client.experimental?.session;
    if (session === undefined || typeof session.contextUsage !== "function") return undefined;
    return { owner: session, call: session.contextUsage };
  }
  function skillList() {
    const skill = client.skill;
    if (skill === undefined || typeof skill.list !== "function") return undefined;
    return { owner: skill, call: skill.list };
  }
  async function skillsFor(directory, signal) {
    const cached = skillsCache.get(directory);
    if (cached !== undefined && Date.now() - cached.at < SKILLS_TTL_MS) return cached.list;
    const listing = skillList();
    if (listing === undefined) return [];
    try {
      const raw = await withTimeout(
        (inner) =>
          listing.call.call(
            listing.owner,
            directory === "" ? undefined : { location: { directory } },
            { signal: inner },
          ),
        signal,
        CALL_TIMEOUT_MS,
      );
      const list = normalizeSkills(raw);
      skillsCache.set(directory, { at: Date.now(), list });
      return list;
    } catch {
      return [];
    }
  }
  async function measure(samples, sessionSample, signal) {
    const usageCall = contextUsage();
    if (usageCall === undefined) return { measurements: [], unavailable: true };
    if (samples.length === 0 && sessionSample === undefined)
      return { measurements: [], unavailable: false };
    const keyOf = (sample) => `${sample.agent}|${sample.directory}|${sample.sessionID}`;
    const targets = new Map();
    for (const sample of samples) targets.set(keyOf(sample), sample);
    if (sessionSample !== undefined) targets.set(keyOf(sessionSample), sessionSample);
    const sessionKey = sessionSample === undefined ? undefined : keyOf(sessionSample);
    const measured = new Map();
    const results = await Promise.all(
      [...targets.entries()].map(async ([key, sample]) => {
        try {
          const raw = await withTimeout(
            (inner) =>
              usageCall.call.call(
                usageCall.owner,
                { sessionID: sample.sessionID, topItems: CONTEXT_TOP_ITEMS, includeText: false },
                { signal: inner },
              ),
            signal,
            CALL_TIMEOUT_MS,
          );
          const usage = fixedContextUsageOf(raw);
          if (usage === undefined) return { key, error: "上下文响应格式异常" };
          const skills = await skillsFor(sample.directory, signal);
          return { key, measurement: fixedContextOfSample(sample, usage, skills) };
        } catch (error) {
          return { key, error: messageOf(error) };
        }
      }),
    );
    let error;
    for (const result of results) {
      if (result.measurement !== undefined) measured.set(result.key, result.measurement);
      else if (result.error !== undefined && error === undefined) error = result.error;
    }
    if (signal?.aborted === true) return { measurements: [], unavailable: false, error: "已取消" };
    const measurements = [];
    const seen = new Set();
    for (const sample of samples) {
      const key = keyOf(sample);
      if (seen.has(key)) continue;
      seen.add(key);
      const measurement = measured.get(key);
      if (measurement !== undefined) measurements.push(measurement);
    }
    const sessionMeasurement = sessionKey === undefined ? undefined : measured.get(sessionKey);
    const unavailable =
      measurements.length === 0 &&
      sessionMeasurement === undefined &&
      error !== undefined &&
      /\b(404|405|not found|not supported|unsupported)\b/i.test(error);
    return {
      measurements,
      ...(sessionMeasurement !== undefined ? { sessionMeasurement } : {}),
      unavailable,
      ...(error !== undefined && !unavailable ? { error } : {}),
    };
  }
  return { measure };
}
//# sourceMappingURL=fixed-context-client.js.map
