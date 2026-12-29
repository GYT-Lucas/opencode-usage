import type { Database } from "bun:sqlite";
/**
 * The persisted shape. Kept separate from opening and recording so a migration
 * can read it without pulling in the recorder or the import layer.
 */
export declare const SCHEMA_VERSION = 15;
export declare const SCHEMA =
  "\nCREATE TABLE IF NOT EXISTS meta (\n  key TEXT PRIMARY KEY,\n  value TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS sessions (\n  session_id TEXT PRIMARY KEY,\n  parent_id TEXT,\n  directory TEXT,\n  title TEXT,\n  started_at INTEGER\n);\n\nCREATE TABLE IF NOT EXISTS prompts (\n  session_id TEXT NOT NULL,\n  message_id TEXT NOT NULL,\n  created_at INTEGER,\n  size_chars INTEGER NOT NULL DEFAULT 0,\n  kind TEXT NOT NULL DEFAULT 'prompt',\n  PRIMARY KEY (session_id, message_id)\n);\nCREATE INDEX IF NOT EXISTS prompts_created ON prompts(created_at);\nCREATE INDEX IF NOT EXISTS prompts_session_at ON prompts(session_id, created_at);\n\nCREATE TABLE IF NOT EXISTS steps (\n  message_id TEXT PRIMARY KEY,\n  session_id TEXT NOT NULL,\n  provider_id TEXT,\n  model_id TEXT,\n  variant TEXT,\n  agent TEXT,\n  input_tokens INTEGER NOT NULL DEFAULT 0,\n  output_tokens INTEGER NOT NULL DEFAULT 0,\n  reasoning_tokens INTEGER NOT NULL DEFAULT 0,\n  cache_read INTEGER NOT NULL DEFAULT 0,\n  cache_write INTEGER NOT NULL DEFAULT 0,\n  cost REAL NOT NULL DEFAULT 0,\n  list_cost REAL,\n  created_at INTEGER,\n  first_token_at INTEGER,\n  streamed_at INTEGER,\n  completed_at INTEGER,\n  finish TEXT,\n  recorded_at INTEGER NOT NULL\n);\nCREATE INDEX IF NOT EXISTS steps_session ON steps(session_id, created_at);\nCREATE INDEX IF NOT EXISTS steps_model ON steps(provider_id, model_id, variant);\nCREATE INDEX IF NOT EXISTS steps_completed ON steps(completed_at);\n-- Every range filter and every ordering compares the step's own clock, which\n-- falls back to the recording time for a step that was already in flight when\n-- the plugin loaded. The index has to cover that expression, or every ranged\n-- view is a full table scan.\nCREATE INDEX IF NOT EXISTS steps_at ON steps(COALESCE(created_at, recorded_at));\nCREATE INDEX IF NOT EXISTS steps_session_at ON steps(session_id, COALESCE(created_at, recorded_at));\n\n-- The compaction timeline: when a compaction ended, by host event ID. The\n-- cost and tokens live in the usage table; the payload that used to be copied\n-- here was never read. Only compactions exist in this table by construction.\nCREATE TABLE IF NOT EXISTS compactions (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  session_id TEXT NOT NULL,\n  message_id TEXT,\n  at INTEGER\n);\nCREATE INDEX IF NOT EXISTS compactions_session ON compactions(session_id, at);\nCREATE INDEX IF NOT EXISTS compactions_at ON compactions(at);\nCREATE UNIQUE INDEX IF NOT EXISTS compactions_message ON compactions(message_id) WHERE message_id IS NOT NULL;\n\n-- Usage the host reports with no assistant step of its own: the compaction\n-- summarisation and the session-title generation. The host publishes it as\n-- session.usage.recorded with a source other than generate, and includes it in\n-- the session's own cost/token totals. Primary key is the host event ID, so a\n-- replayed event never counts twice.\nCREATE TABLE IF NOT EXISTS usage (\n  id TEXT PRIMARY KEY,\n  session_id TEXT NOT NULL,\n  source TEXT NOT NULL,\n  at INTEGER,\n  cost REAL NOT NULL DEFAULT 0,\n  input_tokens INTEGER NOT NULL DEFAULT 0,\n  output_tokens INTEGER NOT NULL DEFAULT 0,\n  reasoning_tokens INTEGER NOT NULL DEFAULT 0,\n  cache_read INTEGER NOT NULL DEFAULT 0,\n  cache_write INTEGER NOT NULL DEFAULT 0\n);\nCREATE INDEX IF NOT EXISTS usage_session_at ON usage(session_id, at);\nCREATE INDEX IF NOT EXISTS usage_at ON usage(at);\n\n-- What entered the context between steps without storing its content: tool\n-- and skill outputs are kept as a name and a size in characters. Prompts and\n-- synthetic notices live in the prompts table, which already carries them.\nCREATE TABLE IF NOT EXISTS context_items (\n  id TEXT PRIMARY KEY,\n  session_id TEXT NOT NULL,\n  at INTEGER NOT NULL,\n  kind TEXT NOT NULL,\n  name TEXT NOT NULL DEFAULT '',\n  size_chars INTEGER NOT NULL DEFAULT 0,\n  message_id TEXT,\n  recorded_at INTEGER NOT NULL\n);\nCREATE INDEX IF NOT EXISTS context_items_session_at ON context_items(session_id, at);\nCREATE INDEX IF NOT EXISTS context_items_at ON context_items(at);\n";
/** Tables carried by `exportNdjson` / `importNdjson`, in import-safe order. */
export declare const TABLES: readonly [
  "sessions",
  "prompts",
  "compactions",
  "steps",
  "usage",
  "context_items",
];
export type TableName = (typeof TABLES)[number];
/** Column shape an import has to respect: the type and the NOT NULL rules. */
export type ImportColumn = {
  name: string;
  /** Declared affinity: `INTEGER`, `REAL`, `TEXT`, `BLOB` or empty. */
  type: string;
  notNull: boolean;
  primaryKey: boolean;
  /** A column with a default may be left out of the import entirely. */
  hasDefault: boolean;
};
/** True when the database carries a table, without throwing on an older file. */
export declare function hasTable(db: Database, name: string): boolean;
/** Column names of a table, or an empty set when the table does not exist. */
export declare function columnsOf(db: Database, table: string): Set<string>;
/** Full column metadata an import has to respect. */
export declare function tableColumns(db: Database, table: string): ImportColumn[];
