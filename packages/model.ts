import { z } from "zod";
export const roles = [
  "Orchestrator",
  "Frontend Engineer",
  "Backend Engineer",
  "QA Engineer",
  "Code Reviewer",
  "Architect",
  "Researcher",
  "Full-Stack Engineer",
  "Security Auditor",
  "DevOps Engineer",
  "UI/UX Designer",
];
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,80}$/)
  .refine((v) => !(v in Object.prototype));
export const teamSchema = z
  .array(
    z.object({
      id,
      name: z.string().trim().min(1).max(60),
      role: z.string().trim().min(1).max(80),
      instructions: z.string().max(4000).default(""),
    }),
  )
  .min(3)
  .max(12)
  .refine(
    (a) => new Set(a.map((x) => x.id)).size === a.length,
    "Agent IDs must be unique",
  );
export const team = ["Atlas", "Pixel", "Bolt", "Scout", "Echo", "Nova"].map(
  (name, i) => ({
    name,
    id: name.toLowerCase(),
    role: roles[i],
    instructions: "",
  }),
);
export const settings = z.strictObject({
  model: z
    .string()
    .regex(/^[\w./:-]{0,100}$/)
    .default(""),
  reasoning: z
    .enum(["", "minimal", "low", "medium", "high", "xhigh"])
    .default("medium"),
  concurrency: z.number().int().min(1).max(12).default(4),
  budget: z.number().int().nonnegative().default(0),
  timeout: z.number().int().min(10).max(86400).default(900),
  retries: z.number().int().min(0).max(5).default(1),
  thresholds: z.array(z.number().min(0).max(100)).max(10).default([25, 10, 5]),
});
export const actions = z.discriminatedUnion("name", [
  z.object({
    name: z.enum([
      "pause",
      "resume",
      "stop",
      "retry",
      "sync",
      "demo",
      "project",
    ]),
  }),
  z.object({
    name: z.literal("run"),
    value: z.string().trim().min(1).max(16000),
  }),
  z.object({ name: z.literal("cancel"), value: id }),
  z.object({ name: z.literal("open"), value: z.uuid() }),
  z.object({ name: z.literal("approve"), value: z.boolean() }),
  z.object({
    name: z.literal("assign"),
    value: z.object({ taskId: id, agentId: id }),
  }),
  z.object({ name: z.literal("team"), value: teamSchema }),
  z.object({ name: z.literal("settings"), value: settings.partial() }),
]);
const tokens = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cached: z.number().nonnegative().optional(),
});
export const eventSchema = z.object({
  id: z.uuid(),
  version: z.literal(1),
  timestamp: z.number(),
  sessionId: z.uuid(),
  agentId: id.optional(),
  taskId: id.optional(),
  type: z
    .string()
    .regex(/^(session|task|agent|workspace|approval|usage)\.[a-z_]+$/),
  payload: z
    .object({
      text: z.string().optional(),
      title: z.string().optional(),
      deps: z.array(id).optional(),
      thread: z.string().optional(),
      activity: z.string().optional(),
      branch: z.string().optional(),
      path: z.string().optional(),
      diff: z.string().optional(),
      files: z.array(z.string()).optional(),
      usage: tokens.optional(),
    })
    .catchall(z.json()),
});
export type Event = z.infer<typeof eventSchema>;
export type Agent = z.infer<typeof teamSchema>[number] & {
  status: string;
  activity?: string;
  thread?: string;
  path?: string;
  branch?: string;
  usage?: z.infer<typeof tokens>;
};
type Task = {
  id: string;
  title: string;
  deps: string[];
  agentId?: string;
  status: string;
};
export function session(
  objective: string,
  demo: boolean,
  agents: z.infer<typeof teamSchema>,
  sid = crypto.randomUUID() as string,
) {
  return {
    id: sid,
    objective,
    demo,
    status: "running",
    agents: agents.map((a) => ({ ...a, status: "idle" }) as Agent),
    tasks: [] as Task[],
    events: [] as Event[],
    approval: undefined as string | undefined,
  };
}
export type Session = ReturnType<typeof session>;
export function apply(s: Session, e: Event) {
  s.events.push(e);
  const { agentId, taskId, type, payload: p } = e;
  const [scope, verb] = type.split(".");
  const a = s.agents.find((a) => a.id === agentId);
  if (scope === "session" && verb !== "started")
    s.status = verb === "resumed" ? "running" : verb;
  if (type === "approval.requested") {
    s.approval = p.text;
    s.status = "waiting";
  }
  if (type === "approval.resolved") {
    s.approval = undefined;
    s.status = "running";
  }
  if (a) {
    if (scope === "agent") {
      if (verb !== "message")
        a.status = ["started", "working"].includes(verb) ? "running" : verb;
      a.activity = p.activity ?? (verb === "message" ? "communicating" : verb);
    }
    for (const k of ["thread", "path", "branch"] as const)
      if (p[k]) a[k] = p[k];
    if (p.usage) {
      const u = (a.usage ??= { input: 0, output: 0, cached: 0 });
      u.input += p.usage.input;
      u.output += p.usage.output;
      u.cached =
        u.cached == null || p.usage.cached == null
          ? undefined
          : u.cached + p.usage.cached;
    }
  }
  if (scope === "task" && taskId) {
    if (verb === "created")
      s.tasks.push({
        id: taskId,
        title: p.title || taskId,
        deps: p.deps || [],
        status: "pending",
      });
    const t = s.tasks.find((t) => t.id === taskId);
    if (t) {
      if (agentId) t.agentId = agentId;
      if (verb !== "created")
        t.status =
          verb === "started"
            ? "running"
            : verb === "assigned"
              ? "pending"
              : verb;
    }
  }
  if (
    ["session.cancelled", "session.failed", "session.interrupted"].includes(
      type,
    )
  ) {
    s.approval = undefined;
    for (const x of [...s.agents, ...s.tasks])
      if (["running", "waiting", "pending", "blocked"].includes(x.status))
        x.status = verb === "interrupted" ? "interrupted" : "cancelled";
  }
}
export type Emit = (
  type: string,
  payload: Record<string, unknown>,
  agentId?: string,
  taskId?: string,
) => void;
export const demoObjective =
  "Build a live latency dashboard for the observability API";
export async function simulate(
  emit: Emit,
  c: {
    signal: AbortSignal;
    paused: boolean;
    concurrency: number;
    cancel: Set<string>;
    assign: Record<string, string>;
  },
  tick = 2200,
) {
  const rows: [string, string, string[], string, string, string][] = [
    [
      "plan",
      "Define the telemetry contract",
      [],
      "atlas",
      "presenting",
      "Agreed on a rolling 60-second window.",
    ],
    [
      "chart",
      "Draw the latency chart",
      ["plan"],
      "pixel",
      "typing",
      "Chart handles gaps in sample data.",
    ],
    [
      "api",
      "Implement the metrics stream",
      ["plan"],
      "bolt",
      "typing",
      "Stream now returns p50 and p95.",
    ],
    [
      "schema",
      "Document sample payloads",
      ["plan"],
      "nova",
      "thinking",
      "Published fixtures for QA.",
    ],
    [
      "join",
      "Integrate dashboard",
      ["chart", "api", "schema"],
      "atlas",
      "communicating",
      "Changes integrated on demo/dashboard.",
    ],
    [
      "test",
      "Test empty and delayed streams",
      ["join"],
      "scout",
      "testing",
      "12 fixture checks passed.",
    ],
    [
      "review",
      "Review integrated changes",
      ["test"],
      "echo",
      "reviewing",
      "Reviewed the patch. No blockers.",
    ],
  ];
  for (const [id, title, deps, a] of rows) {
    emit("task.created", { title, deps }, a, id);
  }
  const done = new Set<string>(),
    active = new Map<string, number>();
  while (done.size < rows.length) {
    c.signal.throwIfAborted();
    for (const [id, title, deps, base, activity, text] of rows) {
      if (done.has(id) || !deps.every((d) => done.has(d))) continue;
      const a = c.assign[id] || base;
      if (c.cancel.has(a)) throw Error("Demo agent cancelled");
      if (!active.has(id)) {
        if (
          c.paused ||
          active.size >= c.concurrency ||
          [...active].some(
            ([k]) => (c.assign[k] || rows.find((r) => r[0] === k)?.[3]) === a,
          )
        )
          continue;
        active.set(id, 0);
        emit("task.started", {}, a, id);
        emit("agent.started", { activity, text: title }, a, id);
      }
      const step = active.get(id)! + 1;
      active.set(id, step);
      if (step === 14) emit("agent.message", { text }, a, id);
      if (step === 20) {
        if (id === "api" || id === "chart")
          emit(
            "workspace.changed",
            {
              branch: "demo/dashboard",
              files: [id + ".ts"],
              diff: "+++ " + id + ".ts\n+export const windowSeconds = 60",
            },
            a,
            id,
          );
        emit("agent.completed", { text }, a, id);
        emit("task.completed", {}, a, id);
        active.delete(id);
        done.add(id);
      }
    }
    await new Promise((r) => setTimeout(r, tick / 20));
  }
}
