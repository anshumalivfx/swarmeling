#!/usr/bin/env node
import { Engine } from "../../packages/engine.ts";
import { settings, team, roles } from "../../packages/model.ts";
import { redact } from "../../packages/store.ts";
import { readUsage } from "../../packages/usage.ts";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { stringify } from "yaml";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
const [cmd, ...args] = process.argv.slice(2);
const help = `swarmeling init | doctor | agents list | ui | usage
swarmeling run [--agents 1..12] "objective" | demo
swarmeling status | sessions | logs [session-id] | stop
Run from the root of a trusted Git repository. A live run uses Codex and creates local commits.
Use Ctrl-C to stop. Final approval needs an interactive terminal.`;
async function main() {
  if (!cmd || ["help", "--help", "-h"].includes(cmd)) return console.log(help);
  if (cmd === "init") {
    writeFileSync(
      "swarmeling.yaml",
      stringify({ config: settings.parse({}), team }),
      { flag: "wx" },
    );
    return console.log(
      "Created swarmeling.yaml. Review and commit it before running.",
    );
  }
  if (cmd === "ui") {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const moduleName = "electron";
    const exe = (await import(moduleName)).default;
    const p = spawnSync(String(exe), [root], { stdio: "inherit" });
    process.exitCode = p.status ?? 1;
    return;
  }
  if (cmd === "doctor") {
    for (const [bin, ...flags] of [
      ["git", "--version"],
      ["codex", "--version"],
      ["codex", "login", "status"],
    ]) {
      const p = spawnSync(bin, flags, { encoding: "utf8", timeout: 10000 });
      console.log(
        bin,
        ...flags,
        redact((p.stdout || p.stderr || p.error?.message || "").trim()),
      );
      if (p.status !== 0) process.exitCode = 1;
    }
    return;
  }
  if (cmd === "usage") return console.log(await readUsage());
  const engine = new Engine();
  engine.select(process.cwd());
  if (cmd === "agents" && args[0] === "list") {
    console.table(engine.agents);
    console.log("Available roles", roles.join(", "));
    return;
  }
  const s = engine.current;
  if (cmd === "status") {
    console.log(
      s
        ? { id: s.id, status: s.status, objective: s.objective, tasks: s.tasks }
        : "No sessions",
    );
    return;
  }
  if (cmd === "sessions") return console.table(engine.state().sessions);
  if (cmd === "logs") {
    if (args[0]) await engine.action({ name: "open", value: args[0] });
    for (const e of engine.current?.events || [])
      console.log(JSON.stringify(e));
    return;
  }
  if (cmd === "stop") {
    await engine.action({ name: "stop" });
    console.log("Stop requested. Check status for confirmation.");
    return;
  }
  if (!["demo", "run"].includes(cmd)) throw Error(help);
  if (args[0] === "--agents") {
    args.shift();
    engine.config = settings.parse({
      ...engine.config,
      concurrency: Number(args.shift()),
    });
  }
  const ask = async (prompt: string) => {
    if (!process.stdin.isTTY) return false;
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      return (
        (
          await rl.question(prompt + " [yes/no] ", {
            signal: engine.active?.controller.signal,
          })
        ).trim() === "yes"
      );
    } catch {
      return false;
    } finally {
      rl.close();
    }
  };
  if (cmd === "demo")
    console.log("Simulated demo · offline · no provider calls");
  engine.onEvent = (e) => {
    console.log(
      new Date(e.timestamp).toISOString(),
      e.agentId || "-",
      e.type,
      e.payload.text || e.payload.title || e.payload.branch || "",
    );
    if (e.type === "approval.requested")
      void ask("Approve reviewed branch?").then((value) => {
        if (engine.current?.status === "waiting")
          return engine.action({ name: "approve", value });
      });
    if (e.type === "session.paused")
      void (async () => {
        while (engine.current?.status === "paused") {
          if (!(await ask("Resume scheduling?"))) {
            if (engine.active) await engine.action({ name: "stop" });
            break;
          }
          await engine.sync().catch(() => {});
          try {
            await engine.action({ name: "resume" });
          } catch (err) {
            console.error(String(err));
          }
        }
      })();
  };
  process.on("SIGINT", () => {
    if (engine.active) void engine.action({ name: "stop" });
  });
  await engine.action({ name: cmd, value: args.join(" ") });
  await engine.finished;
  const session = engine.current;
  if (session)
    console.log(
      JSON.stringify(
        {
          id: session.id,
          simulated: session.demo,
          status: session.status,
          tasks: session.tasks,
          reportedTokens: session.agents.some((a) => a.usage)
            ? engine.spent()
            : null,
          integration: session.events.find((e) =>
            e.payload.branch?.endsWith("/integration"),
          )?.payload.branch,
        },
        null,
        2,
      ),
    );
  if (engine.current?.status !== "completed")
    process.exitCode = engine.current?.status === "cancelled" ? 130 : 1;
}
main().catch((e) => {
  console.error(redact(e.message));
  process.exitCode = 1;
});
