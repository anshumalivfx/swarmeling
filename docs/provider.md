# Codex provider

Swarmeling starts one independent Codex CLI process per assignment or retry. Each receives a bounded role, an objective, its assignment, and summaries of completed work. The local scheduler owns the dependency graph and controls concurrency. These processes do not represent native Codex subagents.

## Before a real run

1. Install a current Codex CLI on PATH. Run `codex --version`, `codex login status` and `codex exec --help` in the same environment that starts Swarmeling. Sign in with `codex login` if necessary. The provider expects a saved local login. It does not forward API keys from the app environment.
2. Check for the flags below. Development used CLI 0.180.0 on macOS. A CLI with different switches or event contracts may fail. Leave the model field empty for Codex's default, or use an exact model ID available on your account. A marketing name is not necessarily a model ID.
3. Choose a trusted, clean, complete Git checkout with at least one commit. Review its tests, scripts, local Git settings and active Codex configuration, including MCP servers, hooks and any writable roots. Use a disposable machine or VM for untrusted code. Worktrees share Git metadata and Codex may have configured external tools. Neither the prompts nor the worktrees are a security boundary.
4. Real runs can consume account allowance or incur provider charges. Use the offline demo to explore without calling Codex.

## Process contract

The provider passes a prompt through stdin and launches the executable directly, without a shell. The equivalent command for the planning and verification stages is

```sh
codex -a never exec --json --no-subagents --disable multi_agent_v2 \
  --sandbox read-only --output-schema /path/to/schema.json -
```

Editors use `workspace-write`. Optional `--model` and `--effort` flags come from settings. Noninteractive attempts cannot ask for escalation. Work requiring broader access should be reviewed manually. Local approval of the finished branch does not grant additional Codex permissions.

The adapter consumes thread IDs, command events, file changes, final agent messages, errors and reported turn usage. It validates both the JSONL events and the final structured output. Unknown item kinds do not create activity. Cached input is a subset of input. Missing usage is not an estimate of remaining quota. Recognized exhausted-usage errors pause dispatch, preserving the current assignment. Verify the account and resume manually when allowed. Resuming retries the assignment in its existing workspace with a new provider thread. Other transient errors use the configured retry count. Timeout is per provider attempt. Cancellation signals the process group on POSIX or requests a process tree stop on Windows and waits for process closure. A process stuck in OS I/O may take longer to exit.

## Git lifecycle

A read-only planning pass analyzes the repository and proposes one to twelve editing tasks. Dependency references must point to earlier tasks. Each wave uses the same integration commit as its starting point. The scheduler prefers higher priority and matching roles, honoring pending reassignments. Each editor gets a fresh worktree and local task branch. Successful changes are committed locally under a Swarmeling automation identity. The supervisor merges only into a new `swarmeling/<id>/integration` branch in stable wave order. Conflicts stop the run. QA and a separate review session inspect the integrated result in read-only mode. Tests that need to write in the repository may be blocked. The provider's verdict is a model report, so independently review code and rerun checks before shipping.

Final approval records acceptance only. Inspect branches from the original checkout using

```sh
git branch --list 'swarmeling/*'
git worktree list
git diff HEAD...swarmeling/YOUR_ID/integration
```

Replace the example branch with the actual one. Swarmeling never switches the original checkout or automatically pushes. Rejection or failure leaves worktrees for inspection in the system temporary directory. Preserve any needed uncommitted files before system cleanup. After resolving or backing up the work, use `git worktree remove <path>` on clean worktrees. Successful runs remove clean worktrees and retain local branches. Roll back by declining the changes and leaving the original branch untouched.

## Development

The injectable `Provider` in `packages/codex.ts` receives the working directory, schema, prompt, abort signal, execution settings and event callback. Implementations return the final JSON string. Tests run against disposable repositories and offline responses. They do not prove a live authenticated model call or guarantee compatibility with future CLI versions.

See [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive/) and the [CLI reference](https://developers.openai.com/codex/cli/reference/).
