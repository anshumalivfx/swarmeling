import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  apply,
  eventSchema,
  session,
  teamSchema,
  type Event,
  type Session,
} from "./model.ts";
export function redact(s: string) {
  return s
    .replace(
      /-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/g,
      "[private key]",
    )
    .replace(
      /(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[\w-]{8,}/g,
      "[secret]",
    )
    .replace(/(https?:\/\/)[^\s/@]+@/gi, "$1[redacted]@")
    .replace(/(bearer\s+)[^\s"',]+/gi, "$1[redacted]")
    .replace(
      /([\w-]*(?:token|password|api[_-]?key|secret|authorization|cookie)["']?\s*[:=]\s*)[^\r\n]+/gi,
      "$1[redacted]",
    )
    .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, "");
}
export const safe = (obj: unknown) =>
  JSON.stringify(obj, (_, v) => (typeof v === "string" ? redact(v) : v));
export const home =
  process.env.SWARMELING_HOME || join(homedir(), ".swarmeling");
export class Store {
  db: DatabaseSync;
  constructor(folder = home) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const db = (this.db = new DatabaseSync(join(folder, "history.sqlite")));
    db.exec(
      "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;",
    );
    if (!db.prepare("PRAGMA user_version").get()?.user_version)
      db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS projects(repo TEXT PRIMARY KEY,prefs TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,repo TEXT,objective TEXT,demo INTEGER,agents TEXT,status TEXT,owner INTEGER,stop INTEGER DEFAULT 0,created INTEGER);
 CREATE INDEX IF NOT EXISTS history ON sessions(repo,created DESC);
 CREATE UNIQUE INDEX IF NOT EXISTS active ON sessions(repo) WHERE status IN ('running','waiting','paused','stopping');
 CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,id TEXT UNIQUE,sid TEXT REFERENCES sessions(id),kind TEXT,data TEXT);
 CREATE INDEX IF NOT EXISTS replay ON events(sid,seq);
 PRAGMA user_version=1;COMMIT;`);
  }
  transaction(fn: () => void) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  list(repo: string) {
    return this.db
      .prepare(
        "SELECT id,objective,status,demo,owner FROM sessions WHERE repo=? ORDER BY created DESC,rowid DESC LIMIT 100",
      )
      .all(repo);
  }
  start(repo: string, s: Session) {
    this.db
      .prepare(
        "INSERT INTO sessions(id,repo,objective,demo,agents,status,owner,created) VALUES(?,?,?,?,?,?,?,?)",
      )
      .run(
        s.id,
        repo,
        redact(s.objective),
        +s.demo,
        safe(s.agents),
        s.status,
        process.pid,
        Date.now(),
      );
  }
  append(s: Session, e: Event) {
    this.transaction(() => {
      this.db
        .prepare("INSERT INTO events(id,sid,kind,data) VALUES(?,?,?,?)")
        .run(e.id, s.id, e.type, JSON.stringify(e));
      this.db
        .prepare("UPDATE sessions SET status=? WHERE id=?")
        .run(s.status, s.id);
    });
  }
  load(repo: string, id: string) {
    const r = this.db
      .prepare("SELECT * FROM sessions WHERE id=? AND repo=?")
      .get(id, repo);
    if (!r) throw Error("Unknown session for project");
    const s = session(
      String(r.objective),
      !!r.demo,
      teamSchema.parse(JSON.parse(String(r.agents))),
      id,
    );
    for (const row of this.db
      .prepare("SELECT data FROM events WHERE sid=? ORDER BY seq")
      .iterate(id))
      apply(s, eventSchema.parse(JSON.parse(String(row.data))));
    return s;
  }
  recover(repo: string) {
    for (const row of this.list(repo)) {
      if (
        !["running", "paused", "waiting", "stopping"].includes(
          String(row.status),
        )
      )
        continue;
      try {
        process.kill(Number(row.owner), 0);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ESRCH") continue;
        const s = this.load(repo, String(row.id));
        const e = eventSchema.parse({
          id: crypto.randomUUID(),
          sessionId: s.id,
          type: "session.interrupted",
          timestamp: Date.now(),
          version: 1,
          payload: {
            text: "Supervisor exited. Inspect retained worktrees before restarting.",
          },
        });
        apply(s, e);
        this.append(s, e);
      }
    }
  }
}
