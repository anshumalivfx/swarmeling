# Quickstart

Use Node 26 and a recent Git with worktree support. Clone the development branch while the pull request is open.

```sh
git clone --branch feat/headquarters https://github.com/anshumalivfx/swarmeling.git
cd swarmeling
npm install
npm test
npm start
```

The repository includes pnpm workspace metadata. If using pnpm in place of npm, permit the Electron installation script and use the same package scripts. The offline development environment had npm only. No package has been published.

## CLI

Set an absolute path once in a POSIX shell. For CLI-only use, `npm install --omit=dev` installs the runtime dependencies. The UI command requires a full install and `npm run build`.

```sh
SWARMELING="$PWD/apps/cli/index.ts"
node "$SWARMELING" doctor
node "$SWARMELING" agents list
node "$SWARMELING" demo
node "$SWARMELING" status
node "$SWARMELING" sessions
node "$SWARMELING" logs
```

To try live editing, change to a trusted scratch repository with a commit. The following command authorizes provider use and local task commits. Confirm that your account allows the cost first.

```sh
node "$SWARMELING" run --agents 2 "Add a README example and a small regression test"
```

Inspect the named integration branch in another shell. Type `yes` to accept when asked. Non-interactive approval defaults to rejection. Run `node "$SWARMELING" stop` in the same project from another terminal, or press Ctrl-C. Wait for a terminal status. Exit 0 indicates success, 1 indicates failure or rejection and 130 indicates cancellation.

## Desktop

Select **Projects** and choose the root directory. The desktop remembers sessions for each selected path. The initial demo uses separate history. Use Command/Ctrl + K to focus the objective and Escape to close inspection. Drag to orbit, right-drag to pan and scroll to zoom. Select a robot to follow it or inspect its output. Press **Show 2D** for a roster without WebGL. Use **Usage** to request an account snapshot and **Settings** for concurrency, graphics and execution limits.
