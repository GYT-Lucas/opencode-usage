import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vite-plus/test";

import { sessionStats } from "../src/core/session-stats.js";

it("aggregates one session's prompts, steps, times, TTFT, TPS and tokens", async ({
  onTestFinished,
}) => {
  const root = await mkdtemp(join(tmpdir(), "opencode-quota-session-stats-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const dbPath = join(root, "opencode.db");
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE session_v2 (id TEXT, fork_session_id TEXT, time_created INTEGER);
      CREATE TABLE session_message (id TEXT, session_id TEXT, type TEXT, time_created INTEGER, data TEXT);
      CREATE TABLE session_part (message_id TEXT, session_id TEXT, ordinal INTEGER, type TEXT, call_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT);
    `);
    const message = db.prepare("INSERT INTO session_message VALUES (?, 'ses_one', ?, ?, ?)");
    // Two top-level prompts, one subagent prompt with a parent.
    message.run("u1", "user", 500, JSON.stringify({ parentID: null }));
    message.run("u2", "user", 5500, "{}");
    message.run("u3", "user", 11500, JSON.stringify({ parentID: "u2" }));
    // Three assistant steps; the third never streamed, so it counts time but no TTFT or TPS.
    message.run(
      "a1",
      "assistant",
      1000,
      JSON.stringify({
        time: { created: 1000, firstToken: 2000, streamed: 4000, completed: 5000 },
        tokens: { input: 100, output: 50, reasoning: 9, cache: { read: 200, write: 0 } },
      }),
    );
    message.run(
      "a2",
      "assistant",
      6000,
      JSON.stringify({
        time: { created: 6000, firstToken: 6500, streamed: 9000, completed: 11000 },
        tokens: { input: 50, output: 30, reasoning: 0, cache: { read: 300, write: 0 } },
      }),
    );
    message.run(
      "a3",
      "assistant",
      12000,
      JSON.stringify({
        time: { created: 12000, completed: 14000 },
        tokens: {},
      }),
    );
    const part = db.prepare(
      "INSERT INTO session_part VALUES (?, 'ses_one', 0, 'tool', ?, ?, ?, ?)",
    );
    part.run("p1", "call_1", 3000, 3600, JSON.stringify({ time: { ran: 3000, completed: 3600 } }));
    // A queued tool never ran: no duration.
    part.run("p2", "call_2", 3700, 3800, JSON.stringify({ time: { completed: 3800 } }));
  } finally {
    db.close();
  }

  const stats = await sessionStats("ses_one", dbPath);
  expect(stats).toEqual({
    prompts: 2,
    steps: 3,
    modelMs: 11_000,
    toolMs: 600,
    ttftMs: 750,
    tps: 89 / 4.5,
    tokens: { input: 150, cacheRead: 500, cacheWrite: 0, output: 80, total: 730 },
    cacheHitPct: 76,
  });
});

it("returns undefined for an unknown session and counts a fork's copied rows as the parent's", async ({
  onTestFinished,
}) => {
  const root = await mkdtemp(join(tmpdir(), "opencode-quota-session-stats-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const dbPath = join(root, "opencode.db");
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE session_v2 (id TEXT, fork_session_id TEXT, time_created INTEGER);
      CREATE TABLE session_message (id TEXT, session_id TEXT, type TEXT, time_created INTEGER, data TEXT);
      CREATE TABLE session_part (message_id TEXT, session_id TEXT, ordinal INTEGER, type TEXT, call_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT);
    `);
    // ses_fork forked at 100 and carries a copy of the parent's old row, which doesn't count.
    db.exec("INSERT INTO session_v2 VALUES ('ses_fork', 'ses_one', 100)");
    const message = db.prepare("INSERT INTO session_message VALUES (?, ?, 'assistant', ?, ?)");
    message.run("old", "ses_fork", 50, JSON.stringify({ time: { created: 50, completed: 60 } }));
    message.run(
      "new",
      "ses_fork",
      150,
      JSON.stringify({
        time: { created: 150, firstToken: 250, streamed: 450, completed: 500 },
        tokens: { input: 10, output: 5, cache: { read: 0, write: 0 } },
      }),
    );
  } finally {
    db.close();
  }

  expect(await sessionStats("ses_missing", dbPath)).toBeUndefined();
  expect(await sessionStats("ses_fork", dbPath)).toEqual({
    prompts: 0,
    steps: 1,
    modelMs: 350,
    toolMs: 0,
    ttftMs: 100,
    tps: 5 / 0.2,
    tokens: { input: 10, cacheRead: 0, cacheWrite: 0, output: 5, total: 15 },
  });
});
