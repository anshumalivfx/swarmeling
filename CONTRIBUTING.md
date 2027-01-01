# Contributing

Branch from the latest development branch and describe the user-visible change, risk and reproduction steps in a pull request. Keep patches small. Run the following after installing dependencies.

```sh
npm run format:check
npm run lint
npm run check
npm test
npm run build
npm run e2e
```

Use the offline protocol fixture for provider tests. Never require credentials in CI. Include a regression test for scheduler changes and screenshots for renderer changes. Record the platform, render backend, preset and viewport with performance samples.

The renderer builds procedural models. Export the six-agent rig with `node apps/desktop/graphics-export.mjs assets/headquarters.glb`. Run Blender in background mode with `--factory-startup --python apps/desktop/graphics-render.py` for a separate offline render. The branding script uses Swift and AppKit on macOS. Mark simulated visuals explicitly.
