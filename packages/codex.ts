import { spawn, execFile } from "node:child_process";
import { createInterface } from "node:readline";
import { z } from "zod";

export type Agent = {
  id: string;
  name: string;
  role: string;
  instructions: string;
};
export type Config = {
  repo: string;
  objective: string;
  sessionId: string;
  agents: Agent[];
  model: string;
  reasoning: string;
  timeout: number;
  retries: number;
};
export type Emit = (
  type: string,
  payload: Record<string, unknown>,
  agentId?: string,
  taskId?: string,
) => void;
export type Request = {
  cwd: string;
  prompt: string;
  write: boolean;
  schema: string;
  config: Config;
  signal: AbortSignal;
  report: (payload: Record<string, unknown>) => void;
};
export type Provider = (request: Request) => Promise<string>;

const count = z.number().int().nonnegative();
const envelope = z.object({
  type: z.string(),
  thread_id: z.string().optional(),
  usage: z
    .object({
      input_tokens: count,
      output_tokens: count,
      cached_input_tokens: count.optional(),
    })
    .nullish(),
  item: z
    .object({
      type: z.string(),
      text: z.string().optional(),
      command: z.string().optional(),
      aggregated_output: z.string().nullish(),
    })
    .optional(),
  error: z.object({ message: z.string() }).optional(),
  message: z.string().optional(),
});

export function parseEvent(line: string) {
  return envelope.parse(JSON.parse(line));
}

// Never forward the enclosing app's arbitrary environment or Git redirections.
export function childEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) =>
      /^(path|home|user|logname|shell|lang|lc_all|term|tmpdir|tmp|temp|systemroot|windir|pathext|appdata|localappdata|userprofile|codex_home|xdg_config_home)$/i.test(
        name,
      ),
    ),
  );
}

// Independent, non-interactive Codex CLI threads. No native nested swarms.
export class UsageExhausted extends Error {}

export function providerFailure(text: string) {
  return /usage_limit_reached|(?:hit|reached|exceeded) (?:your |the )?(?:codex )?usage limit|usage limit (?:reached|exceeded)|insufficient_quota/i.test(
    text,
  )
    ? new UsageExhausted(
        "Codex reported exhausted usage. Check your allowance and resume manually.",
      )
    : new Error(text);
}

export const codex: Provider = async ({
  cwd,
  prompt,
  write,
  schema,
  config,
  signal,
  report,
}) => {
  signal.throwIfAborted();
  if (config.model.startsWith("-")) throw new Error("Invalid model name");
  const args = [
    "-a",
    "never",
    "exec",
    "--json",
    "--no-subagents",
    "--disable",
    "multi_agent_v2",
    "--sandbox",
    write ? "workspace-write" : "read-only",
    "--output-schema",
    schema,
    ...(config.model ? ["--model", config.model] : []),
    ...(config.reasoning ? ["--effort", config.reasoning] : []),
    "-",
  ];
  const windows = process.platform === "win32";
  const child = spawn("codex", args, {
    cwd,
    windowsHide: true,
    detached: !windows,
    env: childEnv(),
  });
  let answer = "",
    diagnostic = "",
    completed = false;
  let failure: Error | undefined;
  let escalation: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    const pid = child.pid;
    if (!pid || escalation) return;
    if (windows) {
      execFile("taskkill.exe", ["/pid", String(pid), "/t", "/f"], () => {});
      return;
    }
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      child.kill();
    }
    escalation = setTimeout(() => {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        /* already exited */
      }
    }, 1500);
  };
  signal.addEventListener("abort", stop, { once: true });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  child.stderr.on("data", (chunk) => {
    diagnostic = (diagnostic + chunk).slice(-1200);
  });
  child.stdin.on("error", () => {
    /* the close status is authoritative */
  });
  lines.on("line", (line) => {
    if (failure || signal.aborted || !line.trim()) return;
    try {
      const e = parseEvent(line);
      if (e.type === "thread.started") report({ thread: e.thread_id });
      if (e.type === "turn.failed")
        failure = providerFailure(e.error?.message ?? "Codex turn failed");
      if (e.type === "error" && e.message) {
        diagnostic = e.message;
        const error = providerFailure(diagnostic);
        if (error instanceof UsageExhausted) failure = error;
      }
      if (e.type === "turn.completed") {
        completed = true;
        const u = e.usage;
        if (u)
          report({
            usage: {
              input: u.input_tokens,
              cached: u.cached_input_tokens,
              output: u.output_tokens,
            },
          });
      }
      if (!e.item) return;
      const i = e.item;
      if (e.type === "item.completed" && i.type === "agent_message")
        answer = i.text ?? "";
      if (i.type === "command_execution") {
        const text =
          e.type === "item.started" ? i.command : i.aggregated_output;
        if (text) report({ text: text.slice(-6000), activity: "working" });
      }
      if (i.type === "file_change")
        report({ text: "File change reported", activity: "typing" });
    } catch (error) {
      failure = new Error("Invalid Codex event or delivery failure", {
        cause: error,
      });
      stop();
    }
  });
  await new Promise<void>((resolve) => {
    child.once("error", (err) => {
      failure = err;
    });
    child.once("close", (code) => {
      if (code !== 0)
        failure ??= providerFailure(
          diagnostic.trim() || "Codex exited with status " + code,
        );
      resolve();
    });
    child.stdin.end(prompt);
  });
  clearTimeout(escalation);
  signal.removeEventListener("abort", stop);
  signal.throwIfAborted();
  if (failure) throw failure;
  if (!completed || !answer)
    throw new Error(
      "No completed Codex response. Check codex login status and CLI version.",
    );
  return answer;
};
