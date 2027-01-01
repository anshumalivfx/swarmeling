// Compute a duration-weighted critical path only when every task finished.
// Durations exclude time waiting for an available worker before task.started.
export function criticalPath(tasks, events) {
  if (!tasks.length || tasks.some((t) => t.status !== "completed")) return null;
  const started = new Map(),
    ended = new Map(),
    paths = new Map();
  for (const e of events) {
    if (e.type === "task.started" && !started.has(e.taskId))
      started.set(e.taskId, e.timestamp);
    if (e.type === "task.completed") ended.set(e.taskId, e.timestamp);
  }
  const empty = { ms: 0, ids: [] };
  const longer = (a, b) => (b.ms >= a.ms ? b : a);
  // Both planners emit parents first. Incomplete replay data has no estimate.
  for (const task of tasks) {
    const ms = ended.get(task.id) - started.get(task.id);
    if (
      !Number.isFinite(ms) ||
      ms < 0 ||
      task.deps.some((id) => !paths.has(id))
    )
      return null;
    const prior = task.deps.map((id) => paths.get(id)).reduce(longer, empty);
    paths.set(task.id, { ms: prior.ms + ms, ids: [...prior.ids, task.id] });
  }
  return [...paths.values()].reduce(longer, empty);
}
