import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { homedir } from "node:os";
import { childEnv } from "./codex.ts";
import { z } from "zod";

type Window = { used: number; reset?: number };
export type Usage = {
  five?: Window;
  week?: Window;
  synced?: number;
  blocked?: boolean;
  stale?: boolean;
};
const bucket = z.object({
  usedPercent: z.number().min(0).max(100),
  windowDurationMins: z.number().nullish(),
  resetsAt: z.number().positive().nullish(),
});
const snapshot = z.object({
  primary: bucket.nullish(),
  secondary: bucket.nullish(),
  spendControlReached: z.boolean().nullish(),
});
export function parseUsage(result: unknown) {
  const data = z
    .object({
      rateLimits: snapshot,
      rateLimitsByLimitId: z.object({ codex: snapshot.optional() }).nullish(),
      ordinaryUsageAllowed: z.boolean().nullish(),
    })
    .parse(result);
  const limits = data.rateLimitsByLimitId?.codex ?? data.rateLimits;
  const u: Usage = {
    synced: Date.now(),
    blocked:
      data.ordinaryUsageAllowed === false ||
      limits.spendControlReached === true,
  };
  for (const b of [limits.primary, limits.secondary]) {
    if (!b) continue;
    if (b.usedPercent >= 100) u.blocked = true;
    const k =
      b.windowDurationMins === 300
        ? "five"
        : b.windowDurationMins === 10080
          ? "week"
          : null;
    if (k)
      u[k] = {
        used: b.usedPercent,
        reset: b.resetsAt ? b.resetsAt * 1000 : undefined,
      };
  }
  return u;
}
export function readUsage(): Promise<Usage> {
  return new Promise((resolve, reject) => {
    const p = spawn("codex", ["app-server"], {
      cwd: homedir(),
      env: childEnv(),
      stdio: ["pipe", "pipe", "ignore"],
      windowsHide: true,
    });
    const timer = setTimeout(() => finish(), 10000);
    let ended = false;
    function finish(u?: Usage) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      p.stdin.end();
      p.kill();
      if (u) resolve(u);
      else
        reject(
          Error(
            "Codex usage unavailable. Check login, connectivity and app-server support.",
          ),
        );
    }
    function send(o: unknown) {
      p.stdin.write(JSON.stringify(o) + "\n");
    }
    p.on("error", () => finish());
    p.stdin.on("error", () => finish());
    p.on("close", () => finish());
    createInterface({ input: p.stdout }).on("line", (line) => {
      try {
        const m = JSON.parse(line);
        if (m.error) return finish();
        if (m.id === 1 && m.result) {
          send({ method: "initialized" });
          send({
            id: 2,
            method: "account/rateLimits/read",
            params: { excludeResetCreditDetails: true },
          });
        }
        if (m.id === 2) finish(parseUsage(m.result));
      } catch {
        finish();
      }
    });
    send({
      id: 1,
      method: "initialize",
      params: {
        clientInfo: {
          name: "swarmeling",
          title: "Swarmeling",
          version: "0.1.0",
        },
      },
    });
  });
}
