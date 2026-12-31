import { symlink, access } from "node:fs/promises";
import { constants } from "node:fs";
import { delimiter, join } from "node:path";

// Limit the test process to the fixture and two known tools. If the fixture
// cannot execute (e.g. noexec temporary directory), never fall back to Codex.
export async function isolatedPath(folder: string) {
  await symlink(process.execPath, join(folder, "node"));
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir.startsWith("/")) continue;
    const git = join(dir, "git");
    try {
      await access(git, constants.X_OK);
    } catch {
      continue;
    }
    await symlink(git, join(folder, "git"));
    return folder;
  }
  throw Error("Git not found on PATH");
}
