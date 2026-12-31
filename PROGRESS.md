# Verification log

## Local checks

Development used macOS arm64, Node 26.13.1, Git 2.54.0 and Codex CLI 0.180.0. The shell lacked registry and GitHub DNS access. Cached JavaScript packages and an available TypeScript 5.9 compiler enabled local checks.

Formatting, syntax and boundary checks, strict TypeScript checks, Vite renderer and engine builds, standalone preview build and the seven-step CLI demo passed. The 18 automated tests cover a simulated Codex executable, real disposable Git repositories, SQLite replay, quota pauses, cancellation, failures and motion. These checks made no live coding requests. Codex reported a ChatGPT login. Account allowance was unavailable.

## Linux desktop verification

The [first CI run](https://github.com/anshumalivfx/swarmeling/actions/runs/52919892551) passed the desktop smoke test but failed the dependency audit. The software renderer was slow. Updated packaging dependency overrides and added a lighter rendering path. The [second CI run](https://github.com/anshumalivfx/swarmeling/actions/runs/52920242738) passed installation, formatting, lint, TypeScript 7, all tests, production build, Electron smoke and npm audit with zero reported vulnerabilities. The repository lockfile and [desktop screenshot](assets/desktop.jpg) came from that clean Linux run and were checked against its SHA-256 digests.

Visually inspected the desktop capture, GLB render and simulated animation frames. The Electron test ran inside Xvfb on Linux. With the Medium preset, SwiftShader software rendering, automatic light materials and a roughly 922 × 758 CSS pixel viewport, the second sampling interval reported **4.8 FPS**. This is a short sample, unsuitable for estimating hardware GPU speed. No 60 FPS claim. Local macOS GUI launches were blocked by the execution sandbox.

## Remaining work

Validate a live authenticated task, real account windows, native GPU speed and accessibility on target machines. Expand the shared floor into additional rooms and gestures, improve large event history handling, support checkpoint continuation beyond replay, and verify signed installers. The packaging workflow requires a manual dispatch and publishes nothing.
