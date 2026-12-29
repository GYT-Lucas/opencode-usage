import { normalizeQuota } from "../shared/lib/quota.js";
export { normalizeQuota } from "../shared/lib/quota.js";
export async function fetchGoQuota(client, location, signal) {
  const usage = client.experimental?.usage;
  if (typeof usage?.limits !== "function") {
    throw new Error("this OpenCode build does not expose Go usage limits");
  }
  const payload = await usage.limits(
    location?.directory !== undefined ? { location: { directory: location.directory } } : undefined,
    signal !== undefined ? { signal } : undefined,
  );
  const data = payload?.data;
  return normalizeQuota(data, Date.now());
}
//# sourceMappingURL=quota-client.js.map
