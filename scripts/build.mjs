import { build } from "vite";
await build({
  root: "apps/desktop",
  base: "./",
  build: { outDir: "../../dist", emptyOutDir: true },
});
await build({
  build: {
    ssr: "packages/engine.ts",
    emptyOutDir: false,
    rolldownOptions: { output: { entryFileNames: "engine.mjs" } },
  },
});
