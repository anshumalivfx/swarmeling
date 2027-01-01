import { isolatedPath } from "./fixtures/isolated-path.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  copyFile,
  chmod,
  mkdir,
  mkdtemp,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Engine } from "../packages/engine.ts";
import { Store } from "../packages/store.ts";
import { git } from "../packages/worktrees.ts";

test(
  "offline CLI protocol → Git integration → approval → SQLite replay",
  {
    skip: process.platform === "win32",
    timeout: 30000,
  },
  async (t) => {
    const folder = await mkdtemp(join(tmpdir(), "swarm-check-"));
    const repo = join(folder, "fixture");
    const executable = join(folder, "codex");
    const old = process.env.PATH;
    const store = new Store(folder);
    const engine = new Engine(store);
    t.after(async () => {
      if (engine.active) await engine.action({ name: "stop" });
      await engine.finished;
      store.db.close();
      process.env.PATH = old;
      await rm(folder, { recursive: true, force: true });
    });
    await mkdir(repo);
    await copyFile(
      new URL("./fixtures/codex.cjs", import.meta.url),
      executable,
    );
    await chmod(executable, 0o700);
    process.env.PATH = await isolatedPath(folder);
    await git(repo, "init", "-b", "main");
    await writeFile(join(repo, "README"), "Fixture");
    await git(repo, "add", "README");
    await git(repo, "commit", "-m", "Fixture");
    engine.select(repo);
    await engine.action({
      name: "settings",
      value: { budget: 18, thresholds: [80] },
    });
    let paused = 0;
    engine.onEvent = (event) => {
      if (event.type === "session.paused") {
        paused++;
        queueMicrotask(async () => {
          await assert.rejects(engine.action({ name: "resume" }), /budget/);
          await engine.action({ name: "settings", value: { budget: 180 } });
          await engine.action({ name: "resume" });
        });
      }
      if (event.type === "approval.requested") {
        queueMicrotask(
          () => void engine.action({ name: "approve", value: true }),
        );
      }
    };
    await engine.action({ name: "run", value: "Fixture implementation" });
    await engine.finished;
    const state = engine.state();
    const s = state.session!;
    assert.equal(s.status, "completed", JSON.stringify(s.events.slice(-3)));
    assert.equal(state.usage.five?.used, 20);
    assert.equal(paused, 1);
    assert.equal(s.events.filter((e) => e.type === "usage.warning").length, 1);
    assert.ok(
      s.events.findIndex((e) => e.type === "session.resumed") <
        s.events.findIndex(
          (e) => e.type === "task.started" && e.taskId === "edit-1",
        ),
    );
    assert.equal(engine.spent(), 5 * 18);
    assert.equal(s.tasks.length, 5);
    assert.ok(s.events.some((e) => e.type === "approval.resolved"));
    assert.ok(!JSON.stringify(s).includes("fixture-secret"));
    assert.equal(await git(repo, "ls-tree", "--name-only", "main"), "README");
    const ref = await git(
      repo,
      "branch",
      "--format=%(refname:short)",
      "--list",
      "swarmeling/*/integration",
    );
    assert.equal(
      await git(repo, "ls-tree", "--name-only", ref),
      "README\napi.txt\nui.txt",
    );
    assert.deepEqual(
      store.load(state.repo, s.id).events,
      JSON.parse(JSON.stringify(s.events)),
    );
  },
);
