import "./bridge.js";
import { criticalPath } from "./criticalPath.js";
import React, {
  useState as state,
  useEffect as effect,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Box,
  FolderOpen,
  Boxes,
  Bot,
  Workflow,
  SquareTerminal,
  GitBranch,
  History,
  Gauge,
  Settings,
  ChevronDown,
  PanelRight,
  Play,
  Pause,
  Square,
  ArrowUp,
  Focus,
  Maximize,
  Minimize,
  X,
  RotateCcw,
  Terminal,
  Monitor,
  Plus,
  Trash2,
} from "lucide-react";
import logo from "./logo.svg";
import "./styles.css";
const Scene = lazy(() => import("./Scene.jsx")),
  Output = lazy(() => import("./Terminal.jsx"));
const pages = {
  Headquarters: Box,
  Projects: FolderOpen,
  Swarms: Boxes,
  Agents: Bot,
  "Task Graph": Workflow,
  Terminal: SquareTerminal,
  Changes: GitBranch,
  Sessions: History,
  Usage: Gauge,
  Settings,
};
const colors = [
  "#ffb44c",
  "#57dcff",
  "#b491ff",
  "#68efac",
  "#ff7969",
  "#fd8dcc",
];
const color = (i) => colors[(i + colors.length) % colors.length];
const basename = (p) => p?.split(/[\\/]/).pop();
const fmt = (t) => new Date(t).toLocaleString();
const num = (n) => (n == null ? "—" : n.toLocaleString());
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
function pref(k, v) {
  const [a, set] = state(() => read(k, v));
  return [
    a,
    (value) => {
      localStorage.setItem(k, JSON.stringify(value));
      set(value);
    },
  ];
}
function Icon({ i: I, label, ...props }) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      {...props}
    >
      <I size={18} strokeWidth={1.8} />
    </button>
  );
}
function Avatar({ i, size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className="avatar"
      style={{ color: color(i), background: color(i) + "18" }}
      fill="currentColor"
    >
      <path d="M19 6h2v7h-2zM5 19h30v7H5z" />
      <circle cx="20" cy="7" r="2" />
      <rect x="8" y="12" width="24" height="19" rx="7" />
      <rect x="10" y="16" width="20" height="12" rx="5" fill="#10141a" />
      {[15, 25].map((x) => (
        <rect
          key={x}
          x={x - 1.7}
          y="19"
          width="3.4"
          height={i % 2 ? 5 : 6}
          rx="1.7"
        />
      ))}
    </svg>
  );
}
function Status({ s }) {
  return (
    <span className={"status muted " + s}>
      <i className="dot" />
      {s || "idle"}
    </span>
  );
}
function Tokens({ u }) {
  return (
    <div className="spread mono">
      {["input", "output", "cached"].map((k) => (
        <div key={k}>
          <small>{k}</small>
          <div>{num(u?.[k])}</div>
        </div>
      ))}
    </div>
  );
}
function Events({ events, agents }) {
  return events.length ? (
    events
      .slice(-80)
      .reverse()
      .map((e, i) => {
        const index = agents.findIndex((a) => a.id === e.agentId);
        const verb = e.type.replaceAll(".", " ");
        const detail =
          e.type === "agent.message"
            ? e.payload.text
            : e.type === "agent.working"
              ? e.payload.activity
              : e.type === "task.created"
                ? e.payload.title
                : null;
        const summary =
          detail ||
          [
            agents[index]?.name,
            index >= 0 ? verb.replace(/^agent /, "") : verb,
            e.taskId,
          ]
            .filter(Boolean)
            .join(" ");
        return (
          <div className="event" key={e.id || i}>
            <i
              className="dot"
              style={{ color: index < 0 ? "#8391a1" : color(index) }}
            />
            <span title={verb}>
              {detail && index >= 0 ? agents[index].name + " · " : ""}
              {summary.slice(0, 90)}
            </span>
            <time title={fmt(e.timestamp)}>
              {new Date(e.timestamp).toLocaleTimeString([], { hour12: false })}
            </time>
          </div>
        );
      })
  ) : (
    <small>Events will appear when a swarm starts.</small>
  );
}
class Boundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}
function Diff({ text }) {
  return (
    <pre>
      {text.split("\n").map((line, i) => (
        <div
          key={i}
          className={
            line.startsWith("+")
              ? "mint"
              : line.startsWith("-")
                ? "error"
                : line.startsWith("@@")
                  ? "warning"
                  : ""
          }
        >
          {line || " "}
        </div>
      ))}
    </pre>
  );
}
function App() {
  const [notice, announce] = state("");
  const [data, set] = state(),
    [error, fail] = state(""),
    [page, go] = state("Headquarters"),
    [selected, select] = state(""),
    [panel, show] = state(innerWidth > 790),
    [follow, track] = state(false),
    [objective, type] = state(""),
    [busy, lock] = state(false),
    [filter, inspect] = state(""),
    [query, search] = state(""),
    [now, tick] = state(Date.now()),
    [focus, expand] = state(false);
  const [prefs, save] = pref("graphics", {
    preset: "Medium",
    reduced: matchMedia("(prefers-reduced-motion:reduce)").matches,
    battery: false,
    flat: false,
  });
  const [teams, saveTeams] = pref("teams", {});
  const [draft, edit] = state(null);
  async function refresh() {
    try {
      const snapshot = await window.swarm.state();
      set(snapshot);
      tick(Date.now());
      return snapshot;
    } catch (e) {
      fail(e.message);
    }
  }
  effect(() => {
    refresh();
    let t = setInterval(refresh, 500);
    return () => clearInterval(t);
  }, []);
  effect(() => {
    function key(e) {
      if (e.key === "Escape") {
        select("");
        expand(false);
        track(false);
        fail("");
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        go("Headquarters");
        expand(false);
        setTimeout(() => document.getElementById("objective")?.focus(), 0);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  effect(() => {
    if (notice) {
      const timer = setTimeout(() => announce(""), 2500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  if (!data)
    return (
      <div className="section">{error || "Connecting to Swarmeling…"}</div>
    );
  const { session: s, team, roles, repo, usage: u, config: c, sessions } = data;
  const agents = s?.agents || team,
    events = s?.events || [],
    tasks = s?.tasks || [],
    agent = agents.find((a) => a.id === selected);
  const active = ["running", "paused", "stopping", "waiting"].includes(
      s?.status,
    ),
    count = agents.filter((a) => a.status === "running").length;
  const runConfig =
    s && !s.demo
      ? events.find((e) => e.type === "session.started")?.payload || c
      : c;
  const limit = (w) =>
    w?.used == null ? "—" : Number((100 - w.used).toFixed(2)) + "%";
  const warn = (w) =>
    w?.used != null && c.thresholds.some((t) => 100 - w.used <= t);
  const pick = (id) => {
    select(id);
    show(true);
    expand(false);
  };
  async function act(name, value) {
    if (name === "run" && !repo) {
      go("Projects");
      return;
    }
    lock(true);
    fail("");
    try {
      await window.swarm.action(name, value);
      const snapshot = await refresh();
      if (name === "run" && snapshot?.session?.id === s?.id) return;
      if (["run", "demo", "retry", "open"].includes(name)) {
        go("Headquarters");
        select("");
        track(false);
        inspect("");
        type("");
      }
      if (name === "team" || name === "project") edit(null);
      if (name === "project") {
        go("Headquarters");
        select("");
        inspect("");
        track(false);
      }
      if (name === "cancel")
        announce("Cancellation requested. Waiting for the agent to exit.");
      if (["team", "settings", "sync"].includes(name))
        announce(
          {
            team: "Team applied",
            settings: "Settings saved",
            sync: "Allowance refreshed",
          }[name],
        );
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  const roster = (list) =>
    list.map((a) => (
      <button
        key={a.id}
        className="agent"
        onClick={() => {
          go("Headquarters");
          pick(a.id);
        }}
      >
        <Avatar i={agents.indexOf(a)} />
        <div className="grow">
          <strong className="trim">{a.name}</strong>
          <small className="trim">{a.role}</small>
        </div>
        <Status s={a.status} />
      </button>
    ));
  const flat = (
    <div className="scroll section" style={{ height: "100%", paddingTop: 80 }}>
      <div className="grid">{roster(agents)}</div>
    </div>
  );
  const settings = (values) => act("settings", values);
  const concurrency = (
    <label className="row tight muted">
      <Bot size={16} />
      <select
        aria-label="Concurrency"
        style={{ padding: "5px" }}
        value={c.concurrency}
        onChange={(e) => settings({ concurrency: Number(e.target.value) })}
      >
        {Array.from({ length: 12 }, (_, i) => (
          <option key={i} value={i + 1}>
            {i + 1} parallel
          </option>
        ))}
      </select>
    </label>
  );
  const approval = s?.approval && (
    <div className="wrap card">
      <strong className="grow break">{s.approval}</strong>
      <button className="secondary" onClick={() => go("Changes")}>
        Changes
      </button>
      <button
        className="danger"
        disabled={busy}
        onClick={() => act("approve", false)}
      >
        Reject
      </button>
      <button
        disabled={busy}
        className="primary"
        onClick={() => act("approve", true)}
      >
        Approve
      </button>
    </div>
  );
  const teamDraft = draft || team;
  const saved = Object.keys(teams);
  const sessionList = sessions.map((v) => (
    <button
      key={v.id}
      className="spread secondary"
      disabled={active}
      onClick={() => act("open", v.id)}
    >
      <span className="trim">{v.objective}</span>
      <small className="optional">{v.id}</small>
      <Status s={v.status} />
    </button>
  ));
  const lines =
    page !== "Terminal"
      ? []
      : events
          .filter((e) => !filter || filter === e.agentId)
          .map((e) =>
            [
              new Date(e.timestamp).toLocaleTimeString(),
              e.agentId,
              e.type,
              e.payload?.text || e.payload?.activity || e.payload?.branch || "",
            ]
              .filter(Boolean)
              .join("  "),
          )
          .filter((line) => line.toLowerCase().includes(query.toLowerCase()));
  const changes = events.filter(
    (e) => e.type.startsWith("workspace.") || e.payload?.diff,
  );
  return (
    <div className="shell">
      <header className="row">
        <div className="brand row">
          <img src={logo} width="30" alt="" />
          <span>Swarmeling</span>
        </div>
        <i className="divider" />
        <button
          className="project"
          title={repo || "Choose project"}
          onClick={() => go("Projects")}
        >
          <FolderOpen size={16} />
          <span className="trim">{basename(repo) || "Choose project"}</span>
          <ChevronDown size={14} />
        </button>
        <div className="grow" />
        <button
          className={
            u.blocked
              ? "error"
              : u.stale || warn(u.five) || warn(u.week)
                ? "warning"
                : ""
          }
          onClick={() => go("Usage")}
          title="Codex remaining allowance"
        >
          <Gauge size={16} />{" "}
          {u.stale
            ? "Stale"
            : u.blocked
              ? "Blocked"
              : warn(u.five) || warn(u.week)
                ? "Low"
                : null}
          <span>5h {limit(u.five)}</span>
          <span className="wide"> · Week {limit(u.week)}</span>
        </button>
        <i className="divider wide" />
        {active ? (
          <button
            className="danger"
            disabled={s.status === "stopping"}
            onClick={() => act("stop")}
          >
            <Square size={13} fill="currentColor" />
            {s.status === "stopping" ? "Stopping…" : "Stop swarm"}
          </button>
        ) : (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => act("demo")}
          >
            <Play size={14} />
            Run demo
          </button>
        )}
      </header>
      <nav>
        {Object.entries(pages).map(([label, i]) => (
          <React.Fragment key={label}>
            {label === "Usage" && <div className="grow" />}
            <Icon
              label={label}
              i={i}
              className={"icon " + (page === label ? "active" : "")}
              onClick={() => go(label)}
            />
          </React.Fragment>
        ))}
      </nav>
      <main>
        {page === "Headquarters" ? (
          <>
            <div className="hq grow">
              <div className="stage grow">
                <div className="world">
                  {prefs.flat ? (
                    flat
                  ) : (
                    <Boundary fallback={flat}>
                      <Suspense
                        fallback={
                          <div className="section">Loading headquarters…</div>
                        }
                      >
                        <Scene
                          agents={agents}
                          selected={selected}
                          onSelect={pick}
                          {...prefs}
                          follow={follow && !!agent}
                        />
                      </Suspense>
                    </Boundary>
                  )}
                </div>
                <div className="spread toolbar">
                  <div className="row glass tight">
                    <h2>Headquarters</h2>
                    {s?.demo && <span className="sim">Simulated demo</span>}
                  </div>
                  <div className="row glass tight">
                    <Icon
                      i={prefs.flat ? Box : Monitor}
                      label={prefs.flat ? "Show 3D" : "Show 2D"}
                      onClick={() => save({ ...prefs, flat: !prefs.flat })}
                    />
                    <Icon
                      i={focus ? Minimize : Maximize}
                      label="Toggle focus mode"
                      onClick={() => expand(!focus)}
                    />
                    <Icon
                      i={PanelRight}
                      label="Toggle team panel"
                      onClick={() => {
                        expand(false);
                        show(!panel);
                      }}
                    />
                  </div>
                </div>
                {!prefs.flat && (
                  <div className="hints wide">
                    Drag to orbit　·　Scroll to zoom　·　Click an agent to
                    inspect
                  </div>
                )}
              </div>
              {(!focus || s?.approval) && (
                <div className="composer stack">
                  {s?.status === "paused" && (
                    <small className="warning">
                      {events.findLast((e) => e.type === "session.paused")
                        ?.payload?.text ||
                        "Scheduling paused. Active sessions can finish."}
                    </small>
                  )}
                  {["failed", "interrupted"].includes(s?.status) && (
                    <small className="error break">
                      {events
                        .findLast((e) => e.type === "session." + s.status)
                        ?.payload?.text?.slice(0, 220) ||
                        "Restart begins a new run from the selected project."}
                    </small>
                  )}
                  {approval || (
                    <div className="spread">
                      <div className="row grow">
                        {s ? (
                          <>
                            <Status s={s.status} />
                            <span className="trim" title={s.objective}>
                              {s.objective}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="dot mint" />
                            <strong>New objective</strong>
                          </>
                        )}
                      </div>
                      {active && ["running", "paused"].includes(s.status) ? (
                        <button
                          className="secondary"
                          title="Running tasks continue during a scheduling pause"
                          onClick={() =>
                            act(s.status === "paused" ? "resume" : "pause")
                          }
                        >
                          {s.status === "paused" ? (
                            <Play size={14} />
                          ) : (
                            <Pause size={14} />
                          )}
                          {s.status === "paused"
                            ? "Resume"
                            : "Pause scheduling"}
                        </button>
                      ) : ["failed", "interrupted"].includes(s?.status) ? (
                        <button
                          className="secondary"
                          onClick={() => act("retry")}
                        >
                          <RotateCcw size={14} />
                          Restart run
                        </button>
                      ) : (
                        concurrency
                      )}
                    </div>
                  )}
                  {active ? (
                    <div className="row">
                      <div className="progress grow mint">
                        <div
                          style={{
                            width:
                              (100 *
                                tasks.filter((t) => t.status === "completed")
                                  .length) /
                                (tasks.length || 1) +
                              "%",
                          }}
                        />
                      </div>
                      <small>
                        {tasks.filter((t) => t.status === "completed").length} /{" "}
                        {tasks.length} tasks complete
                      </small>
                    </div>
                  ) : (
                    <form
                      className="prompt row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (objective.trim()) act("run", objective.trim());
                      }}
                    >
                      <Terminal size={19} className="mint" />
                      <input
                        id="objective"
                        className="grow"
                        placeholder="What should your swarm build?"
                        aria-label="Objective"
                        value={objective}
                        onChange={(e) => type(e.target.value)}
                      />
                      <button
                        disabled={busy || !objective.trim()}
                        className="primary"
                      >
                        Start swarm <ArrowUp size={16} />
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
            {panel && !focus && (
              <aside>
                {agent ? (
                  <div className="section stack">
                    <div className="spread">
                      <h2>Agent inspector</h2>
                      <Icon
                        i={X}
                        label="Close inspector"
                        onClick={() => {
                          select("");
                          track(false);
                        }}
                      />
                    </div>
                    <div className="row">
                      <Avatar size={54} i={agents.indexOf(agent)} />
                      <div className="grow">
                        <h2 className="trim">{agent.name}</h2>
                        <p>{agent.role}</p>
                      </div>
                    </div>
                    <div className="spread">
                      <Status s={agent.status} />
                      <button
                        className={follow ? "chosen icon" : "icon"}
                        onClick={() => track(!follow)}
                      >
                        <Focus size={15} />
                        {follow ? "Following" : "Follow"}
                      </button>
                    </div>
                    {tasks
                      .filter((t) => t.agentId === agent.id)
                      .map((t) => (
                        <div key={t.id}>
                          <Status s={t.status} />
                          <p>{t.title}</p>
                        </div>
                      ))}
                    {approval && (
                      <button
                        className="secondary"
                        onClick={() => go("Changes")}
                      >
                        Review approval
                      </button>
                    )}
                    <p className="mono">
                      {[agent.thread, agent.branch, agent.path]
                        .filter(Boolean)
                        .join("\n")}
                    </p>
                    <div className="mono break">
                      {s?.demo
                        ? "Simulated"
                        : (runConfig.model || "Codex default") +
                          " · " +
                          (runConfig.reasoning || "default reasoning")}
                    </div>
                    <Tokens u={agent.usage} />
                    <button className="secondary" onClick={() => go("Usage")}>
                      5h {limit(u.five)} · Week {limit(u.week)}
                    </button>
                    {changes.some((e) => e.agentId === agent.id) && (
                      <button
                        className="secondary"
                        onClick={() => go("Changes")}
                      >
                        Review changes
                      </button>
                    )}
                    <button
                      className="secondary"
                      onClick={() => {
                        inspect(agent.id);
                        search("");
                        go("Terminal");
                      }}
                    >
                      Inspect output
                    </button>
                    {active && agent.status === "running" && (
                      <button
                        className="danger"
                        onClick={() => act("cancel", agent.id)}
                      >
                        Cancel agent
                      </button>
                    )}
                    <pre>
                      {events
                        .filter(
                          (e) => e.agentId === agent.id && e.payload?.text,
                        )
                        .slice(-2)
                        .map((e) => e.payload.text)
                        .join("\n") || "No output yet"}
                    </pre>
                  </div>
                ) : (
                  <>
                    <div className="section spread">
                      <h2>
                        Agents <small>　{agents.length}</small>
                      </h2>
                      <button
                        onClick={() => show(false)}
                        title="Collapse panel"
                      >
                        {count} active <X size={14} />
                      </button>
                    </div>
                    <div className="roster">{roster(agents)}</div>
                  </>
                )}
                <div className="timeline section grow">
                  <div className="spread" style={{ marginBottom: 16 }}>
                    <h2>Activity</h2>
                    <Icon
                      label="Open terminal"
                      i={SquareTerminal}
                      onClick={() => {
                        inspect(selected);
                        go("Terminal");
                      }}
                    />
                  </div>
                  <Events
                    events={events.filter(
                      (e) => !agent || e.agentId === selected,
                    )}
                    agents={agents}
                  />
                </div>
              </aside>
            )}
          </>
        ) : (
          <section className="page">
            <div className="stack">
              <div className="spread" style={{ marginBottom: 10 }}>
                <h1>{page}</h1>
                {s?.demo && <span className="sim">Simulated demo</span>}
              </div>
              {page === "Projects" && (
                <>
                  <div className="spread card">
                    <div className="grow">
                      <h2>{basename(repo) || "No repository selected"}</h2>
                      <p>{repo}</p>
                    </div>
                    <button
                      disabled={active}
                      className="primary"
                      onClick={() => act("project")}
                    >
                      Choose repository
                    </button>
                  </div>
                  <p>
                    Select a trusted local Git repository. Wait for the active
                    swarm to finish before changing projects.
                  </p>
                  <h2>Sessions</h2>
                  {sessionList}
                </>
              )}
              {page === "Agents" && (
                <>
                  <p>
                    Choose an agent to inspect its current assignment, output
                    and usage.
                  </p>
                  <div className="grid">{roster(agents)}</div>
                </>
              )}
              {page === "Sessions" &&
                (sessions.length ? sessionList : <p>No saved sessions.</p>)}
              {page === "Terminal" && (
                <>
                  <div className="row">
                    <select
                      aria-label="Agent output"
                      value={filter}
                      onChange={(e) => inspect(e.target.value)}
                    >
                      <option value="">All agents</option>
                      {agents.map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                    <input
                      className="grow"
                      placeholder="Search output"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </div>
                  <Suspense fallback="Opening terminal…">
                    <Output
                      lines={lines.length ? lines : ["No matching output."]}
                    />
                  </Suspense>
                </>
              )}
              {page === "Changes" && (
                <>
                  {approval}
                  <p>{s?.objective || "Workspace changes appear here."}</p>
                  {changes.map((e, i) => (
                    <div key={i} className="card stack">
                      <h3>
                        {agents.find((a) => a.id === e.agentId)?.name} ·{" "}
                        {e.type}
                      </h3>
                      <p className="mono">
                        {e.payload?.branch} {e.payload?.path}
                      </p>
                      <p>{e.payload?.files?.join("\n") || e.payload?.text}</p>
                      {e.payload?.diff && <Diff text={e.payload.diff} />}
                    </div>
                  ))}
                </>
              )}
              {page === "Task Graph" && (
                <Graph
                  events={events}
                  tasks={tasks}
                  agents={agents}
                  act={act}
                  active={active}
                />
              )}
              {page === "Usage" && (
                <Usage
                  {...{
                    agents,
                    u,
                    c: runConfig,
                    warn,
                    limit,
                    count,
                    now,
                    act,
                    concurrency,
                  }}
                />
              )}
              {page === "Settings" && (
                <SettingsPage
                  {...{ prefs, save, c, settings, concurrency, u, limit }}
                />
              )}
              {page === "Swarms" && (
                <Teams
                  {...{
                    teamDraft,
                    edit,
                    roles,
                    teams,
                    saveTeams,
                    saved,
                    act,
                    active,
                    concurrency,
                  }}
                />
              )}
            </div>
          </section>
        )}
      </main>
      {notice && !error && (
        <div
          role="status"
          className="toast card mint"
          style={{ background: "#152826", borderColor: "#395550" }}
        >
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="row toast card">
          <p className="error">{error}</p>
          <Icon i={X} label="Dismiss" onClick={() => fail("")} />
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);

function Usage({ agents, u, c, warn, limit, count, now, act, concurrency }) {
  const reports = agents.filter((a) => a.usage);
  const total = reports.length
    ? Object.fromEntries(
        ["input", "output", "cached"].map((k) => [
          k,
          reports.some((a) => a.usage[k] == null)
            ? null
            : reports.reduce((sum, a) => sum + a.usage[k], 0),
        ]),
      )
    : null;
  function remaining(ms) {
    if (ms <= 0) return "Refresh allowance";
    let n = Math.ceil(ms / 1000);
    return [
      Math.floor(n / 86400) + "d",
      (Math.floor(n / 3600) % 24) + "h",
      (Math.floor(n / 60) % 60) + "m",
      (n % 60) + "s",
    ].join(" ");
  }
  return (
    <>
      {u.stale && (
        <p className="warning" role="alert">
          Showing the last known allowance. Refresh before relying on these
          values.
        </p>
      )}
      {u.blocked && (
        <p className="error" role="alert">
          Codex reported no available allowance. Refresh after reset and resume
          scheduling.
        </p>
      )}
      <div className="spread">
        <p>
          {u.synced
            ? "Last synced " + fmt(u.synced)
            : "Provider allowance unavailable"}
        </p>
        <button className="secondary" onClick={() => act("sync")}>
          Refresh allowance
        </button>
      </div>
      <div className="grid">
        {[
          ["Five-hour window", u.five],
          ["Weekly window", u.week],
        ].map(([label, w]) => (
          <div key={label} className="card stack">
            <h2>{label}</h2>
            <div className="spread">
              <h1 className={warn(w) ? "warning" : "mint"}>{limit(w)} left</h1>
              <small>
                {w?.used != null ? w.used + "% consumed" : "Unavailable"}
              </small>
            </div>
            <div className={"progress " + (warn(w) ? "warning" : "mint")}>
              <div style={{ width: 100 - (w?.used ?? 100) + "%" }} />
            </div>
            {w?.reset ? (
              <>
                <time title={new Date(w.reset).toUTCString()}>
                  Resets {fmt(w.reset)}
                </time>
                <p>{remaining(w.reset - now)}</p>
              </>
            ) : (
              <p>Reset unavailable</p>
            )}
            {warn(w) && (
              <p className="warning">
                At or below{" "}
                {Math.min(...c.thresholds.filter((t) => 100 - w.used <= t))}%
                remaining. Consider reducing concurrency.
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="wrap card">
        <span className="grow">
          {c.model || "Codex default"} · {c.reasoning || "default reasoning"} ·{" "}
          {count} active
        </span>
        {concurrency}
      </div>
      <div className="stack card">
        <h2>
          Reported session tokens ·{" "}
          {total?.input != null && total?.output != null
            ? num(total.input + total.output)
            : "Unavailable"}
        </h2>
        <p>
          Cached tokens are included in input. These counts do not measure
          account allowance.
        </p>
        <Tokens u={total} />
        {agents.map((a) => (
          <div key={a.id} className="spread rule">
            <strong>{a.name}</strong>
            <Tokens u={a.usage} />
          </div>
        ))}
      </div>
    </>
  );
}

function SettingsPage({ prefs, save, c, settings, concurrency, u, limit }) {
  return (
    <>
      <div className="spread">
        <h2>Codex</h2>
        <small>
          Remaining · 5h {limit(u.five)} · Week {limit(u.week)}
        </small>
      </div>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          for (const key of ["budget", "timeout", "retries"])
            values[key] = Number(values[key]);
          values.thresholds = values.thresholds
            .split(",")
            .filter((v) => v.trim())
            .map(Number);
          settings(values);
        }}
      >
        <div className="grid">
          <label className="field">
            Model
            <input
              name="model"
              defaultValue={c.model}
              placeholder="Codex default"
            />
          </label>
          <label className="field">
            Reasoning
            <select name="reasoning" defaultValue={c.reasoning}>
              {["", "minimal", "low", "medium", "high", "xhigh"].map((k) => (
                <option key={k} value={k}>
                  {k || "Codex default"}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Token budget per run (0 disables)
            <input
              type="number"
              required
              min={0}
              name="budget"
              defaultValue={c.budget}
            />
          </label>
          <label className="field">
            Timeout in seconds
            <input
              name="timeout"
              type="number"
              required
              min={10}
              max={86400}
              defaultValue={c.timeout}
            />
          </label>
          <label className="field">
            Retries
            <input
              name="retries"
              type="number"
              required
              min={0}
              max={5}
              defaultValue={c.retries}
            />
          </label>
          <label className="field">
            Warn at remaining percentages
            <input name="thresholds" defaultValue={c.thresholds.join(", ")} />
          </label>
        </div>
        <div className="spread">
          {concurrency}
          <button className="primary">Save settings</button>
        </div>
      </form>
      <h2>Headquarters</h2>
      <div className="card stack">
        <label className="spread">
          Graphics quality
          <select
            value={prefs.preset}
            onChange={(e) => save({ ...prefs, preset: e.target.value })}
          >
            {["Low", "Medium", "High", "Cinematic"].map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
        </label>
        {[
          ["reduced", "Reduce motion"],
          ["battery", "Save battery"],
          ["flat", "Use 2D dashboard"],
        ].map(([key, title]) => (
          <label className="spread" key={key}>
            {title}
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={(e) => save({ ...prefs, [key]: e.target.checked })}
            />
          </label>
        ))}
      </div>
    </>
  );
}

function Teams({
  teamDraft: list,
  edit,
  roles,
  teams,
  saveTeams,
  saved,
  act,
  active,
  concurrency,
}) {
  const [name, set] = state("");
  const sensitive = [
    name,
    ...list.flatMap((a) => [a.name, a.instructions, a.role]),
  ].some((v) =>
    /(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[\w-]{8,}|BEGIN [^-]*PRIVATE KEY|(?:token|password|key|secret|authorization|cookie)\s*[:=]|bearer\s+\S+|https?:\/\/[^\s/@]+@/i.test(
      v,
    ),
  );
  return (
    <>
      <div className="spread">
        <p>
          Configure the team for your next run. The offline demo has its own
          cast.
        </p>
        {concurrency}
      </div>
      <div className="wrap">
        <input
          className="grow"
          placeholder="Team name"
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="secondary"
          disabled={!name.trim() || sensitive}
          onClick={() => {
            if (
              !Object.hasOwn(teams, name.trim()) ||
              confirm("Replace this team preset?")
            )
              saveTeams({ ...teams, [name.trim()]: list });
          }}
        >
          Save preset
        </button>
        <button
          className="primary"
          disabled={active || sensitive}
          onClick={() => act("team", list)}
        >
          Apply team
        </button>
      </div>
      <div className="wrap">
        {sensitive && (
          <p className="error" role="alert">
            Remove possible credentials before saving this preset.
          </p>
        )}
        {saved.map((k) => (
          <div key={k} className="row tight">
            <button
              className="secondary"
              onClick={() => {
                set(k);
                edit(teams[k]);
              }}
            >
              {k}
            </button>
            <Icon
              label="Delete preset"
              i={Trash2}
              onClick={() => {
                if (confirm("Delete this team preset?"))
                  saveTeams(
                    Object.fromEntries(
                      Object.entries(teams).filter(([key]) => key !== k),
                    ),
                  );
              }}
            />
          </div>
        ))}
      </div>
      <datalist id="roles">
        {roles.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <div className="grid">
        {list.map((a, i) => {
          const change = (k) => (e) =>
            edit(
              list.map((b) => (a === b ? { ...a, [k]: e.target.value } : b)),
            );
          return (
            <div className="stack card" key={a.id}>
              <div className="row">
                <Avatar i={i} />
                <input
                  className="grow"
                  aria-label="Agent name"
                  value={a.name}
                  onChange={change("name")}
                />
                <Icon
                  label="Remove agent"
                  i={Trash2}
                  disabled={list.length <= 3}
                  onClick={() => edit(list.filter((b) => a !== b))}
                />
              </div>
              <input
                list="roles"
                value={a.role}
                aria-label="Role"
                onChange={change("role")}
              />
              <textarea
                value={a.instructions}
                placeholder="Custom instructions"
                onChange={change("instructions")}
              />
            </div>
          );
        })}
        <button
          className="secondary"
          disabled={list.length >= 12}
          onClick={() =>
            edit([
              ...list,
              {
                id: crypto.randomUUID(),
                name: "New agent",
                role: "Researcher",
                instructions: "",
              },
            ])
          }
        >
          <Plus size={15} /> Add agent
        </button>
      </div>
    </>
  );
}

function Graph({ tasks, events, agents, act, active }) {
  const [chosen, choose] = state("");
  if (!tasks.length) return <p>Start a swarm to see dependencies.</p>;
  const critical = criticalPath(tasks, events);
  const pos = new Map(),
    rows = [];
  for (const t of tasks) {
    const column = Math.max(
      0,
      ...t.deps.map((id) => (pos.get(id)?.column ?? -1) + 1),
    );
    const row = rows[column] || 0;
    rows[column] = row + 1;
    pos.set(t.id, { column, x: column * 245 + 3, y: row * 125 + 3 });
  }
  const task =
    tasks.find((t) => t.id === chosen) ||
    tasks.find((t) => t.status === "running") ||
    tasks[0];
  const longest = Math.max(...rows);
  for (const p of pos.values()) p.y += 62 * (longest - rows[p.column]);
  return (
    <>
      <p>
        {rows.length} dependency stages · {tasks.length} tasks
      </p>
      {critical && (
        <small
          className="warning break"
          title="Based on observed task durations, excluding scheduling gaps"
        >
          Critical path · {(critical.ms / 1000).toFixed(2)} s ·{" "}
          {critical.ids.join(" → ")}
        </small>
      )}
      <div className="scroll" style={{ maxHeight: "55vh" }}>
        <div
          className="graph"
          style={{ width: rows.length * 245, height: longest * 125 }}
        >
          <svg width="100%" height="100%">
            {tasks.flatMap((t) =>
              t.deps.map((id) => {
                const a = pos.get(id),
                  b = pos.get(t.id);
                return (
                  a && (
                    <path
                      key={id + t.id}
                      d={[
                        "M",
                        a.x + 204,
                        a.y + 52,
                        "C",
                        a.x + 228,
                        a.y + 52,
                        b.x - 24,
                        b.y + 52,
                        b.x,
                        b.y + 52,
                      ].join(" ")}
                      fill="none"
                      stroke={
                        task.id === t.id || task.id === id
                          ? "#72e2c4"
                          : "#536270"
                      }
                      strokeWidth="2"
                    />
                  )
                );
              }),
            )}
          </svg>
          {tasks.map((t) => (
            <button
              key={t.id}
              title={t.title}
              className={
                "node " +
                (task === t ? "selected " : "") +
                (critical?.ids.includes(t.id) ? "critical" : "")
              }
              style={{ left: pos.get(t.id).x, top: pos.get(t.id).y }}
              onClick={() => choose(t.id)}
            >
              <Status s={t.status} />
              <strong className="trim">{t.title}</strong>
              <small className="trim">
                {agents.find((a) => a.id === t.agentId)?.name || "Unassigned"}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className="card stack">
        <h2>{task.title}</h2>
        <p>Dependencies · {task.deps.join(", ") || "None"}</p>
        {active && task.status === "pending" && (
          <label className="spread">
            Assigned agent
            <select
              value={task.agentId || ""}
              onChange={(e) =>
                act("assign", { taskId: task.id, agentId: e.target.value })
              }
            >
              <option disabled value="">
                Auto
              </option>
              {agents.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </>
  );
}
