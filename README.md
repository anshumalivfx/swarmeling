![Six Swarmelings working together in a miniature engineering studio](assets/headquarters.gif)

# Swarmeling

**One prompt. An entire workforce.** Swarmeling runs independent Codex sessions on a local Git project. Watch assignments in an interactive Three.js headquarters, inspect what each worker changed and decide whether to accept the integration branch.

*The animation above is a simulated Blender render of the scene geometry with offline lighting and screens. [Watch the MP4](assets/headquarters.mp4) or [inspect the GLB](assets/headquarters.glb).*

## Try the offline demo

Use Node.js 26 and Git. From a checkout of this branch, run

```sh
npm ci
npm start
```

Choose **Run demo**. Follow a robot, open **Task Graph** to see three parallel assignments and inspect the simulated diff in **Changes**. The demo needs no account or network after installation. For a standalone browser build, run `npm run preview` and open `dist/preview/index.html`. Only the desktop and CLI have access to local projects.

![Electron headquarters during an offline demo on Linux](assets/desktop.jpg)

*Actual Electron screenshot from the Linux smoke test, running the simulated objective.*

## Give it a real task

1. Check `node apps/cli/index.ts doctor`. Sign in separately with `codex login`. Review [provider requirements](docs/provider.md).
2. Select a trusted, clean Git root under **Projects**. Review the team and scope before starting. Live sessions can consume allowance and incur charges.
3. Enter a focused objective, for example “Add a CSV exporter for the summary table and a test for quoted fields.” Follow the planning, implementation, QA and review sessions.
4. Inspect the integration diff. Accepting records your decision. You choose whether to merge later. The application never pushes or deploys.

The headless entry point works without Electron or a GPU.

```sh
node apps/cli/index.ts demo
node apps/cli/index.ts sessions
node apps/cli/index.ts logs
```

## What you control

- Set up to 12 concurrent assignments, with four by default. Give agents roles and instructions, save team presets and reassign pending work.
- Pause scheduling while running jobs finish. Request cancellation for one active worker or stop the run.
- Review attributed patches, searchable output, usage reports and retained branches. Reopen event history from SQLite.
- Monitor reported five-hour and weekly allowance where supported. See local reset times, UTC tooltips and token breakdowns. Unavailable values stay blank. A token budget limits new scheduling after usage reports arrive.

## Status

This is a development preview. Tests exercise real Git and SQLite with a simulated Codex executable. [Linux CI](https://github.com/anshumalivfx/swarmeling/actions/runs/52920242738) also exercised the Electron interface under Xvfb. Live provider execution, native GPU performance, macOS and Windows desktop behavior, and installers still need validation. The current floor has a shared operations display, server racks and individual workstations. Dedicated rooms and full character navigation remain future work.

[Quickstart](QUICKSTART.md) · [Configuration](docs/configuration.md) · [Architecture](ARCHITECTURE.md) · [Troubleshooting](docs/troubleshooting.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
