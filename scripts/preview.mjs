import { build } from "vite";
import fs from "node:fs";
await build({
  root: "apps/desktop",
  base: "./",
  build: {
    outDir: "../../dist/preview",
    emptyOutDir: true,
    rolldownOptions: { output: { codeSplitting: false, format: "iife" } },
  },
});
const p = "dist/preview/index.html";
fs.writeFileSync(
  p,
  fs
    .readFileSync(p, "utf8")
    .replace('type="module"', "defer")
    .replaceAll("crossorigin", ""),
);
