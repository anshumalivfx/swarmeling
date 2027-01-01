import { isolatedPath } from "./fixtures/isolated-path.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { parsePlan, run, type Control } from "../packages/runtime.ts";
import { parseEvent, type Provider, type Emit } from "../packages/codex.ts";
import { git } from "../packages/worktrees.ts";

const proposal = JSON.stringify({
  summary: "Build two modules then combine",
  tasks: [
    { title: "api", role: "Backend Engineer", priority: 4, dependencies: [] },
    { title: "ui", role: "Frontend Engineer", priority: 4, dependencies: [] },
    {
      title: "both",
      role: "Backend Engineer",
      priority: 1,
      dependencies: [1, 2],
    },
  ],
});
const success = JSON.stringify({ success: true, summary: "Done" });

test("validate plans and Codex usage events", () => {
  assert.throws(() => parsePlan(proposal.replace("[1,2]", "[3]")));
  assert.throws(() =>
    parseEvent('{"type":"turn.completed","usage":{"input_tokens":-1}}'),
  );
  const line =
    '{"type":"turn.completed","usage":{"input_tokens":33,"cached_input_tokens":20,"output_tokens":13}}';
  assert.deepEqual(parseEvent(line), JSON.parse(line));
});
async function setup(t: import("node:test").TestContext) {
  const repo = await mkdtemp(join(tmpdir(), "swarm-test-"));
  const roots = new Set<string>();
  t.after(async () => {
    await rm(repo, { recursive: true, force: true });
    for (const path of roots) await rm(path, { recursive: true, force: true });
  });
  await git(repo, "init", "-b", "main");
  await writeFile(join(repo, "README"), "fixture");
  await git(repo, "add", "README");
  await git(repo, "commit", "-m", "base");
  const agents = [
    "Architect",
    "Backend Engineer",
    "Frontend Engineer",
    "QA Engineer",
    "Code Reviewer",
  ].map((role, i) => ({ role, id: String(i), name: role, instructions: "" }));
  const config = {
    repo,
    objective: "Build fixture",
    sessionId: "test",
    agents,
    model: "",
    reasoning: "medium",
    timeout: 10,
    retries: 0,
  };
  const events: string[] = [];
  const emit: Emit = (type, payload, _agent, id) => {
    events.push(type + ":" + id);
    if (type === "workspace.created") {
      const root = dirname(String(payload.path));
      if (root.startsWith(join(tmpdir(), "swarmeling-"))) roots.add(root);
    }
  };
  const control: Control = {
    signal: new AbortController().signal,
    paused: false,
    concurrency: 2,
    cancel: new Set(),
    assign: {},
    approve: async () => true,
  };
  return {
    repo,
    events,
    control,
    start: (provider: Provider) => run(config, emit, control, provider),
    config,
  };
}
test("parallel isolated edits, integration before dependents, retry, QA, review and approval", async (t) => {
  const { repo, start, events, config, control } = await setup(t);
  config.retries = 1;
  const ready = Promise.withResolvers<void>();
  let busy = 0,
    peak = 0,
    attempts = 0,
    approved = false;
  control.approve = async () => (approved = true);
  await start(async ({ prompt, cwd, write }) => {
    const { assignment } = JSON.parse(prompt.split("\n")[1]);
    if (assignment.startsWith("Analyse")) {
      if (!attempts++) throw new Error("transient");
      return proposal;
    }
    if (write) {
      if (assignment === "both")
        for (const name of ["api", "ui"])
          assert.equal(await readFile(join(cwd, name), "utf8"), name);
      busy++;
      peak = Math.max(peak, busy);
      if (busy === 2) ready.resolve();
      // Wait for the second worktree instead of assuming Git takes under 20 ms.
      await Promise.race([
        ready.promise,
        delay(5000, undefined, { ref: false }),
      ]);
      await writeFile(join(cwd, assignment), assignment);
      busy--;
    } else assert.equal(await readFile(join(cwd, "both"), "utf8"), "both");
    return success;
  });
  assert.equal(attempts, 2);
  assert.equal(peak, 2);
  assert.ok(approved);
  assert.ok(events.includes("task.completed:review"));
  assert.equal(await git(repo, "branch", "--show-current"), "main");
  assert.equal(await git(repo, "status", "--porcelain"), "");
  assert.equal(await git(repo, "ls-tree", "--name-only", "HEAD"), "README");
  assert.equal((await git(repo, "worktree", "list")).split("\n").length, 1);
});
test("conflict detected without touching original branch", async (t) => {
  const { repo, start, events } = await setup(t);
  await assert.rejects(
    start(async ({ write, prompt, cwd }) => {
      if (!write) return proposal;
      await writeFile(join(cwd, "README"), prompt);
      return success;
    }),
  );
  assert.ok(events.includes("workspace.conflict:edit-2"));
  assert.equal(await readFile(join(repo, "README"), "utf8"), "fixture");
});
test("dirty checkout refused, individual cancellation waits for provider exit", async (t) => {
  const { repo, start, control } = await setup(t);
  await writeFile(join(repo, "README"), "local");
  await assert.rejects(
    start(async () => proposal),
    /Commit or stash/,
  );
  await writeFile(join(repo, "README"), "fixture");
  let stopped = false;
  await assert.rejects(
    start(async ({ signal }) => {
      control.cancel.add("0");
      try {
        await delay(2000, null, { signal });
      } finally {
        stopped = true;
      }
      return proposal;
    }),
  );
  assert.ok(stopped);
});
test("rejection preserves isolated changes", async (t) => {
  const { control, start } = await setup(t);
  control.approve = async () => false;
  await assert.rejects(
    start(async ({ prompt }) =>
      prompt.includes("Analyse repository") ? proposal : success,
    ),
    /Approval declined/,
  );
});

test("configured Git filters are rejected before checkout", async (t) => {
  const { repo, start } = await setup(t);
  await git(repo, "config", "filter.example.clean", "unused");
  await assert.rejects(
    start(async () => proposal),
    /custom Git drivers/,
  );
});

test("explicit quota exhaustion pauses and resumes the same job", async (t) => {
  const { start, control, events } = await setup(t);
  const { providerFailure } = await import("../packages/codex.ts");
  let count = 0;
  const running = start(async ({ prompt }) => {
    if (!count++) throw providerFailure("usage_limit_reached");
    return prompt.includes("Analyse repository") ? proposal : success;
  });
  for (let i = 0; i < 100 && !control.paused; i++) await delay(25);
  assert.equal(control.paused, true);
  assert.equal(count, 1);
  assert.ok(events.includes("task.blocked:plan"));
  control.paused = false;
  await running;
  assert.equal(count, 7);
});

test(
  "Codex adapter streams JSONL and waits for process cancellation",
  { skip: process.platform === "win32" },
  async (t) => {
    const { repo, config } = await setup(t);
    const { codex } = await import("../packages/codex.ts");
    const old = process.env.PATH;
    t.after(() => {
      process.env.PATH = old;
    });
    const lines = [
      { type: "thread.started", thread_id: "abc" },
      {
        type: "item.started",
        item: { type: "command_execution", command: "ls" },
      },
      {
        type: "item.completed",
        item: { type: "agent_message", text: success },
      },
      {
        type: "turn.completed",
        usage: { input_tokens: 50, output_tokens: 2, cached_input_tokens: 12 },
      },
    ];
    await writeFile(
      join(repo, "codex"),
      `#!/usr/bin/env node
const args=process.argv.slice(2)
if (!args.includes('--json') || !args.includes('read-only') || !args.includes('--no-subagents')) process.exit(1)
if (args.includes('sleep')) setInterval(()=>{},10000)
for(const line of ${JSON.stringify(lines)}) console.log(JSON.stringify(line))
`,
      { mode: 0o700 },
    );
    process.env.PATH = await isolatedPath(repo);
    const reports: Record<string, unknown>[] = [];
    const abort = new AbortController();
    const req = {
      config,
      cwd: repo,
      prompt: "fixture",
      write: false,
      schema: "ignored",
      signal: abort.signal,
      report: (e: Record<string, unknown>) => {
        reports.push(e);
      },
    };
    assert.equal(await codex(req), success);
    assert.deepEqual(reports, [
      { thread: "abc" },
      { text: "ls", activity: "working" },
      { usage: { input: 50, output: 2, cached: 12 } },
    ]);
    config.model = "sleep";
    const monitor = setTimeout(() => abort.abort(), 3000);
    try {
      await assert.rejects(
        codex({
          ...req,
          report: () => abort.abort(new Error("operator stopped")),
        }),
        /operator stopped/,
      );
    } finally {
      clearTimeout(monitor);
    }
  },
);

test("cancelling an editor lets siblings finish and blocks dependent work", async (t) => {
  const { start, control, events } = await setup(t);
  await assert.rejects(
    start(async ({ write, prompt, signal }) => {
      if (!write) return proposal;
      if (prompt.includes('"assignment":"api"')) {
        control.cancel.add("1");
        await delay(2000, null, { signal });
      } else await delay(150, null, { signal });
      return success;
    }),
    /Cancelled/,
  );
  assert.ok(events.includes("task.completed:edit-2"));
  assert.ok(!events.includes("task.started:edit-3"));
});
