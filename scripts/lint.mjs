import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
for (const root of ["packages", "apps", "scripts", "tests"]) {
  for (const path of readdirSync(root, { recursive: true })) {
    if (!/\.(?:[cm]?js|jsx|ts)$/.test(path)) continue;
    const file = join(root, path),
      source = readFileSync(file, "utf8");
    if (!path.endsWith("jsx"))
      execFileSync(process.execPath, ["--check", file]);
    if (file === join("scripts", "lint.mjs")) continue;
    assert.doesNotMatch(
      source,
      /\b(?:eval|new Function)\s*\(|dangerouslySetInnerHTML|shell:\s*true|--dangerously-bypass-|nodeIntegration:\s*true|contextIsolation:\s*false/,
      file,
    );
    if (file.startsWith(join("apps", "desktop")) && /\.(jsx|js)$/.test(path))
      assert.doesNotMatch(source, /from ['"](?:node:|electron)/, file);
  }
}
