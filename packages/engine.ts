import { Store, redact, safe } from "./store.ts";
import {
  roles,
  settings,
  team,
  teamSchema,
  session,
  actions,
  simulate,
  apply,
  eventSchema,
  demoObjective,
  type Session,
  type Emit,
} from "./model.ts";
import { readUsage, type Usage } from "./usage.ts";
import { run, type Control } from "./runtime.ts";
import { realpathSync, readFileSync, existsSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { git } from "./worktrees.ts";
import { z } from "zod";
export class Engine {
  store: Store;
  repo = "";
  config = settings.parse({});
  agents = team;
  current?: Session;
  active?: {
    controller: AbortController;
    control: Control;
    resolve?: (v: boolean) => void;
    emit: Emit;
  };
  finished?: Promise<void>;
  usage: Usage = {};
  syncing?: Promise<void>;
  onEvent?: (e: ReturnType<typeof eventSchema.parse>) => void;
  constructor(store = new Store()) {
    this.store = store;
  }
  select(path: string) {
    if (this.active) throw Error("Stop the current run first");
    const repo = path ? realpathSync(path) : "";
    const file = join(repo, "swarmeling.yaml");
    const saved = this.store.db
      .prepare("SELECT prefs FROM projects WHERE repo=?")
      .get(repo);
    let prefs = saved ? JSON.parse(String(saved.prefs)) : {};
    if (repo && existsSync(file)) {
      const st = lstatSync(file);
      if (!st.isFile() || st.size > 65536)
        throw Error("Invalid swarmeling.yaml");
      const doc = z
        .strictObject({
          team: teamSchema.optional(),
          config: settings.optional(),
        })
        .parse(parse(readFileSync(file, "utf8"), { maxAliasCount: 0 }));
      prefs = { ...prefs, ...doc };
    }
    const config = settings.parse(prefs.config || {}),
      agents = teamSchema.parse(prefs.team || team);
    if (safe({ config, agents }) !== JSON.stringify({ config, agents }))
      throw Error(
        "Remove credentials and control characters from project configuration",
      );
    this.store.recover(repo);
    this.repo = repo;
    this.config = config;
    this.agents = agents;
    const last = this.store.list(repo)[0];
    this.current = last ? this.store.load(repo, String(last.id)) : undefined;
  }
  state() {
    const sessions = this.store.list(this.repo);
    if (
      !this.active &&
      this.current &&
      ["running", "waiting", "paused", "stopping"].includes(this.current.status)
    )
      this.current = this.store.load(this.repo, this.current.id);
    return {
      roles,
      team: this.agents.map((a) => ({ ...a, status: "idle" })),
      config: this.config,
      repo: this.repo,
      usage: this.usage,
      sessions,
      session: this.current,
    };
  }
  sync() {
    return (this.syncing ??= readUsage()
      .then((u) => {
        const prev = this.usage;
        this.usage = u;
        for (const window of ["five", "week"] as const) {
          const current = u[window];
          if (!current || !this.active || this.current?.demo) continue;
          const remaining = 100 - current.used;
          const threshold = [...this.config.thresholds]
            .sort((a, b) => a - b)
            .find(
              (t) =>
                remaining <= t &&
                (prev[window] == null || 100 - prev[window]!.used > t),
            );
          if (threshold !== undefined)
            this.active.emit("usage.warning", {
              window,
              threshold,
              text:
                (window === "week" ? "Weekly" : "Five-hour") +
                " allowance at or below " +
                threshold +
                "%. Consider reducing concurrency.",
            });
        }
        if (u.blocked)
          this.pauseFor(
            "Provider allowance exhausted. Sync and resume after reset.",
          );
      })
      .catch((e) => {
        this.usage = { ...this.usage, stale: true };
        throw e;
      })
      .finally(() => {
        this.syncing = undefined;
      }));
  }
  pauseFor(text: string) {
    const a = this.active;
    if (a && !this.current?.demo && this.current?.status === "running") {
      a.control.paused = true;
      a.emit("session.paused", { text });
    }
  }
  spent() {
    return (
      this.current?.agents.reduce(
        (n, a) => n + (a.usage ? a.usage.input + a.usage.output : 0),
        0,
      ) || 0
    );
  }
  async action(raw: unknown) {
    const cmd = actions.parse(raw),
      a = this.active,
      s = this.current;
    switch (cmd.name) {
      case "sync":
        return this.sync();
      case "team":
      case "settings": {
        if (safe(cmd.value) !== JSON.stringify(cmd.value))
          throw Error("Remove possible credentials from settings");
        if (cmd.name === "team") {
          if (a) throw Error("Team is running");
          this.agents = teamSchema.parse(JSON.parse(safe(cmd.value)));
        } else {
          this.config = settings.parse({ ...this.config, ...cmd.value });
          if (a) {
            a.control.concurrency = this.config.concurrency;
            if (this.config.budget && this.spent() >= this.config.budget)
              this.pauseFor(
                "Token budget reached. Raise the budget before resuming.",
              );
          }
        }
        this.store.db
          .prepare("INSERT OR REPLACE INTO projects VALUES(?,?)")
          .run(this.repo, safe({ config: this.config, team: this.agents }));
        return;
      }
      case "open":
        if (a) throw Error("Swarm active");
        this.current = this.store.load(this.repo, cmd.value);
        return;
      case "run":
      case "demo":
      case "retry": {
        if (a) throw Error("Swarm already running");
        const demo = cmd.name === "demo" || (cmd.name === "retry" && !!s?.demo);
        const objective = demo
          ? demoObjective
          : cmd.name === "run"
            ? cmd.value
            : s?.objective;
        if (!objective) throw Error("Missing objective");
        if (!demo && !this.repo) throw Error("Choose a repository first");
        if (!demo && redact(objective) !== objective)
          throw Error(
            "Remove credentials or control characters from objective",
          );
        this.start(objective, demo);
        return;
      }
      case "stop":
        if (!a) {
          if (
            !s ||
            !["running", "paused", "waiting", "stopping"].includes(s.status)
          )
            throw Error("No active run");
          this.store.db
            .prepare("UPDATE sessions SET stop=1 WHERE id=?")
            .run(s.id);
          return;
        }
        a.emit("session.stopping", {});
        a.controller.abort();
        a.resolve?.(false);
        return;
    }
    if (!a || !s) throw Error("No active swarm in this process");
    switch (cmd.name) {
      case "pause":
        this.guard("running");
        a.control.paused = true;
        a.emit("session.paused", {
          text: "New assignments paused. Active work continues.",
        });
        return;
      case "resume":
        this.guard("paused");
        if (!s.demo && this.usage.blocked)
          throw Error("Synchronise allowance after reset before resuming");
        if (!s.demo && this.config.budget && this.spent() >= this.config.budget)
          throw Error("Increase the token budget to resume");
        a.control.paused = false;
        a.emit("session.resumed", {});
        return;
      case "cancel":
        if (
          !s.agents.some(
            (x) =>
              x.id === cmd.value && ["running", "waiting"].includes(x.status),
          )
        )
          throw Error("Agent is not active");
        a.control.cancel.add(cmd.value);
        return;
      case "approve":
        this.guard("waiting");
        if (!a.resolve) throw Error("No approval pending");
        a.emit("approval.resolved", { approved: cmd.value });
        a.resolve(cmd.value);
        a.resolve = undefined;
        return;
      case "assign": {
        const { taskId, agentId } = cmd.value;
        if (
          !s.tasks.some((x) => x.id === taskId && x.status === "pending") ||
          !s.agents.some((x) => x.id === agentId)
        )
          throw Error("Choose a pending task and team member");
        a.control.assign[taskId] = agentId;
        a.emit("task.assigned", {}, agentId, taskId);
        return;
      }
      default:
        throw Error("Unsupported action");
    }
  }
  guard(status: string) {
    if (this.current?.status !== status) throw Error("Run must be " + status);
  }
  start(objective: string, demo: boolean) {
    const s = session(objective, demo, demo ? team : this.agents);
    this.store.start(this.repo, s);
    this.current = s;
    const controller = new AbortController();
    const emit: Emit = (type, payload, agentId, taskId) => {
      const e = eventSchema.parse({
        version: 1,
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        sessionId: s.id,
        type,
        agentId,
        taskId,
        payload: JSON.parse(safe(payload)),
      });
      apply(s, e);
      this.store.append(s, e);
      this.onEvent?.(e);
      if (type === "usage.exhausted")
        this.pauseFor("Provider usage exhausted. Resume after reset.");
      if (
        payload.usage &&
        this.config.budget &&
        this.spent() >= this.config.budget
      )
        this.pauseFor(
          "Token budget reached. Raise the budget before resuming.",
        );
    };
    const control: Control = {
      signal: controller.signal,
      concurrency: this.config.concurrency,
      paused: false,
      cancel: new Set(),
      assign: Object.create(null),
      approve: (text) =>
        new Promise((resolve) => {
          if (controller.signal.aborted) return resolve(false);
          this.active!.resolve = resolve;
          emit("approval.requested", { text });
        }),
    };
    this.active = { controller, control, emit };
    const cfg = {
      ...this.config,
      repo: this.repo,
      agents: this.agents,
      objective,
      sessionId: s.id,
    };
    emit("session.started", {
      model: cfg.model,
      reasoning: cfg.reasoning,
      concurrency: cfg.concurrency,
      demo,
    });
    const watch = setInterval(() => {
      if (
        !controller.signal.aborted &&
        this.store.db.prepare("SELECT stop FROM sessions WHERE id=?").get(s.id)
          ?.stop
      )
        void this.action({ name: "stop" });
    }, 300);
    const poll = demo
      ? undefined
      : setInterval(() => this.sync().catch(() => {}), 60000);
    this.finished = (async () => {
      try {
        if (demo) await simulate(emit, control);
        else {
          await this.sync().catch(() => {});
          if (this.usage.blocked) this.pauseFor("Provider usage exhausted.");
          controller.signal.throwIfAborted();
          await run(cfg, emit, control);
        }
        controller.signal.throwIfAborted();
        emit("session.completed", {
          text: "Completed " + s.tasks.length + " tasks.",
        });
      } catch (e) {
        emit(
          controller.signal.aborted ? "session.cancelled" : "session.failed",
          { text: String(e) },
        );
      } finally {
        clearInterval(watch);
        clearInterval(poll);
        this.active = undefined;
      }
    })();
  }
}
export async function validateProject(path: string) {
  const root = realpathSync(path);
  if (realpathSync(await git(root, "rev-parse", "--show-toplevel")) !== root)
    throw Error("Select repository root");
  return root;
}
