import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, redact } from "../packages/store.ts";
import { Engine } from "../packages/engine.ts";
import {
  session,
  team,
  actions,
  eventSchema,
  apply,
} from "../packages/model.ts";
import { parseUsage } from "../packages/usage.ts";
function fixture(t: import("node:test").TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "swarm-store-"));
  const store = new Store(dir);
  t.after(() => {
    store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return store;
}
test("unknown IPC operations, unsafe identifiers and invalid budgets are denied", () => {
  for (const input of [
    { name: "exec", value: "ls" },
    { name: "open", value: "../../" },
    { name: "cancel", value: "__proto__" },
    { name: "settings", value: { concurrency: 0 } },
    { name: "settings", value: { budget: -1 } },
    { name: "settings", value: { repo: "/tmp" } },
  ])
    assert.throws(() => actions.parse(input));
});
test("history is project scoped, active session is exclusive and interrupted runs recover", (t) => {
  const store = fixture(t),
    s = session("example", true, team);
  store.start("repo", s);
  assert.throws(() => store.start("repo", session("other", false, team)));
  assert.throws(() => store.load("another", s.id));
  store.db.exec("UPDATE sessions SET owner=2147483647");
  store.recover("repo");
  assert.equal(store.load("repo", s.id).status, "interrupted");
  store.start("repo", session("new", true, team));
});
test("stop persists only after simulation settles, paused schedules accept no new tasks", async (t) => {
  const engine = new Engine(fixture(t));
  await engine.action({ name: "demo" });
  await engine.action({ name: "pause" });
  assert.equal(engine.current?.status, "paused");
  await engine.action({ name: "resume" });
  await engine.action({ name: "stop" });
  assert.equal(String(engine.current?.status), "stopping");
  await engine.finished;
  assert.equal(engine.store.load("", engine.current!.id).status, "cancelled");
  await assert.rejects(engine.action({ name: "approve", value: true }));
});
test("account snapshot uses duration not ordering and never infers resets or authorisation", () => {
  const u = parseUsage({
    ordinaryUsageAllowed: false,
    rateLimits: {
      primary: { usedPercent: 33, windowDurationMins: 10080 },
      secondary: { usedPercent: 60, windowDurationMins: 300, resetsAt: 1234 },
    },
  });
  assert.equal(u.week?.used, 33);
  assert.equal(u.week?.reset, undefined);
  assert.equal(u.five?.reset, 1234000);
  assert.equal(u.blocked, true);
  assert.equal(
    parseUsage({
      rateLimits: { primary: { usedPercent: 100, windowDurationMins: 60 } },
    }).blocked,
    true,
  );
  assert.equal(
    parseUsage({
      rateLimits: { primary: { usedPercent: 10, windowDurationMins: 60 } },
    }).five,
    undefined,
  );
  assert.throws(() =>
    parseUsage({ rateLimits: { primary: { usedPercent: -2 } } }),
  );
});
test("provider token counts retain unavailable cached counts", () => {
  const s = session("goal", false, team);
  for (const cached of [undefined, 2])
    apply(
      s,
      eventSchema.parse({
        id: crypto.randomUUID(),
        version: 1,
        type: "agent.working",
        timestamp: 1,
        sessionId: s.id,
        agentId: team[0].id,
        payload: { usage: { input: 12, output: 3, cached } },
      }),
    );
  assert.deepEqual(s.agents[0].usage, {
    input: 24,
    output: 6,
    cached: undefined,
  });
});
test("common secret signatures, URL credentials and control codes are removed", () => {
  const clean = redact(
    'https://me:bad@host\nAPI_KEY="bad"\nBearer bad\n\x1b[1mghp_badbadbadbad',
  );
  assert.doesNotMatch(clean, /bad|\x1b/);
});
