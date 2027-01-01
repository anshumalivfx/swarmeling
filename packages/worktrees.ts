import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { realpath } from "node:fs/promises";
import { childEnv } from "./codex.ts";

const execute = promisify(execFile);
const flags = [
  "-c",
  "core.hooksPath=" + (process.platform === "win32" ? "NUL" : "/dev/null"),
  "-c",
  "core.fsmonitor=false",
  "-c",
  "commit.gpgSign=false",
  "-c",
  "merge.gpgSign=false",
  "-c",
  "user.name=Swarmeling",
  "-c",
  "user.email=swarmeling@localhost",
  "-c",
  "rerere.enabled=false",
  "-c",
  "submodule.recurse=false",
  "--no-pager",
];

export async function git(cwd: string, ...args: string[]) {
  const { stdout } = await execute("git", [...flags, ...args], {
    cwd,
    encoding: "utf8",
    env: {
      ...childEnv(),
      GIT_TERMINAL_PROMPT: "0",
      GIT_NO_LAZY_FETCH: "1",
      GIT_ATTR_NOSYSTEM: "1",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    },
    maxBuffer: 16 * 1024 * 1024,
    timeout: 45000,
    windowsHide: true,
  });
  return stdout.trimEnd();
}

export async function validateRepo(repo: string) {
  // Worktree checkout, diff and merge can execute locally configured programs.
  // Inspect names only, before any operation that might invoke a driver.
  const keys = (
    await git(
      repo,
      "config",
      "--local",
      "--name-only",
      "--no-includes",
      "--null",
      "--list",
    )
  ).split("\0");
  const unsafe =
    /^(include(if)?\.|filter\.|diff\..*(external|command|textconv)$|merge\..*driver$|core\.(worktree|sshcommand)|extensions\.(worktreeconfig|partialclone)|remote\..*promisor$)/i;
  if (keys.some((k) => unsafe.test(k)))
    throw new Error(
      "Repository has custom Git drivers, includes or worktree settings. Use a clean, full clone.",
    );
  const top = await git(repo, "rev-parse", "--show-toplevel");
  if ((await realpath(repo)) !== (await realpath(top)))
    throw new Error("Choose a Git repository root");
  if (
    await git(repo, "ls-files", "--", ".codex/config.toml", ".codex/hooks.json")
  )
    throw new Error(
      "Project-local Codex configuration requires manual review. Use a clone without automation hooks or provider overrides.",
    );
  if (await git(repo, "status", "--porcelain"))
    throw new Error("Commit or stash changes before starting a swarm");
  return git(repo, "rev-parse", "--verify", "HEAD^{commit}");
}

export async function changes(path: string, base: string) {
  const names = await git(path, "diff", "--name-only", "-z", base, "HEAD");
  const diff = await git(
    path,
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--stat",
    "--patch",
    base,
    "HEAD",
  );
  return {
    files: names.split("\0").filter(Boolean),
    diff:
      diff.length > 150000
        ? diff.slice(0, 150000) +
          "\n… truncated. Inspect full branch with git diff."
        : diff,
  };
}

export async function commit(
  path: string,
  branch: string,
  base: string,
  id: string,
) {
  if (
    (await git(path, "branch", "--show-current")) !== branch ||
    (await git(path, "rev-parse", "HEAD")) !== base
  )
    throw new Error("Unexpected Git history change in " + path);
  await git(path, "add", "--all", "--", ".");
  const files = (await git(path, "diff", "--cached", "--name-only", "-z"))
    .split("\0")
    .filter(Boolean);
  if (
    files.some((f) =>
      /(^|\/)(\.env($|\.)|id_(rsa|ed25519)$|\.codex\/|\.gitmodules$)|\.(pem|p12|key)$/i.test(
        f,
      ),
    )
  )
    throw new Error(
      "Sensitive file or configuration change requires manual inspection in " +
        path,
    );
  if (files.length) await git(path, "commit", "-m", "Swarmeling task " + id);
  return git(path, "rev-parse", "HEAD");
}

// Git refuses removal of dirty worktrees. Retain those and all task branches for manual recovery.
export async function release(repo: string, path: string) {
  if (await git(path, "status", "--porcelain", "--ignored")) return false;
  await git(repo, "worktree", "remove", "--", path);
  return true;
}
