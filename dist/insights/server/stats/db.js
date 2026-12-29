/**
 * Public surface of the stats database. The implementation is split by
 * responsibility so a migration, a recorder write and an NDJSON import can be
 * read and tested without loading the whole engine. This barrel preserves the
 * import path every caller and test already uses.
 */
export { SCHEMA_VERSION, TABLES, hasTable } from "./schema.js";
export { openStatsDb, openStatsDbReadOnly, openStatsDbWrite } from "./open.js";
export {
  recordCompaction,
  recordContextItem,
  recordPrompt,
  recordStep,
  recordUsage,
  upsertSession,
} from "./records.js";
export { exportNdjson, importNdjson } from "./ndjson.js";
//# sourceMappingURL=db.js.map
