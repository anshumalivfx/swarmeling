// Browser preview is offline and has no filesystem or process capabilities.
import {
  roles,
  team,
  settings,
  session,
  apply,
  simulate,
  demoObjective,
  actions,
} from "../../packages/model.ts";
if (!window.swarm) {
  const data = {
    roles,
    team,
    repo: "",
    config: settings.parse({}),
    sessions: [],
    usage: {},
  };
  let control;
  const runs = new Map();
  window.swarm = {
    state: async () => structuredClone(data),
    action: async (name, value) => {
      actions.parse({ name, value });
      if (name === "settings") {
        Object.assign(data.config, value);
        if (control) control.concurrency = data.config.concurrency;
        return;
      }
      if (name === "team") {
        data.team = value;
        return;
      }
      if (name === "open" && !control) {
        data.session = runs.get(value);
        return;
      }
      if (["demo", "retry"].includes(name) && !control) {
        const s = (data.session = session(demoObjective, true, team));
        runs.set(s.id, s);
        data.sessions.unshift(s);
        const ac = new AbortController();
        control = {
          ac,
          signal: ac.signal,
          paused: false,
          cancel: new Set(),
          assign: {},
          concurrency: data.config.concurrency,
        };
        const emit = (type, payload = {}, agentId, taskId) =>
          apply(s, {
            id: crypto.randomUUID(),
            version: 1,
            timestamp: Date.now(),
            sessionId: s.id,
            type,
            payload,
            agentId,
            taskId,
          });
        emit("session.started");
        simulate(emit, control)
          .then(
            () => emit("session.completed"),
            () => emit("session.cancelled"),
          )
          .finally(() => (control = null));
      } else if (control && name === "stop") {
        data.session.status = "stopping";
        control.ac.abort();
      } else if (control && ["pause", "resume"].includes(name)) {
        control.paused = name === "pause";
        data.session.status = control.paused ? "paused" : "running";
      } else if (control && name === "cancel") control.cancel.add(value);
      else if (control && name === "assign")
        control.assign[value.taskId] = value.agentId;
      else
        throw Error(
          "Open the desktop app for local projects and Codex access.",
        );
    },
  };
}
