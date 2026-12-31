# Configuration

Run the CLI's `init` command in a trusted checkout to create `swarmeling.yaml` without overwriting an existing file. Review and commit it before a live run. A minimal file follows.

```yaml
config:
  model: ""
  reasoning: medium
  concurrency: 4
  timeout: 900
  retries: 1
  budget: 0
  thresholds: [25, 10, 5]
```

Model defaults to the local CLI selection. Reasoning accepts an empty string, minimal, low, medium, high or xhigh, subject to provider support. Timeout is seconds per attempt (10–86400). Retries range from 0 to 5. Concurrency ranges from 1 to 12 and is additionally bounded by available team members. The CLI flag `--agents` changes the scheduling limit for one invocation.

The optional top-level `team` list contains 3–12 agents with unique alphanumeric IDs allowing underscores and hyphens, name, role and optional instructions. Use `init` to see a full example. The local file takes precedence over saved sections when reopening the project. The renderer stores named team presets and graphics preferences locally. Never enter secrets.

## Usage

The engine requests [account/rateLimits/read](https://developers.openai.com/codex/app-server/) via Codex app-server on startup of a real run, every minute during it and on manual refresh. Windows are identified by 300 or 10080 minutes. Percent remaining is 100 minus the reported percentage. Reset dates are derived from provider Unix seconds. No reset is inferred from elapsed time. If the read fails, the previous snapshot is marked stale. Without a prior snapshot, usage is unavailable.

A provider denial, exhausted window or explicit quota error pauses new assignments. Refresh after reset, then resume manually. If the CLI has no account data it still enforces its own limits. Lower concurrency to reduce simultaneous use. Thresholds are remaining percentages. Budget is a soft limit for reported input plus output tokens. Cached input is a subset of input. Reports arrive after turns and in-flight work may exceed the budget. Zero disables the budget. No local token count estimates your remaining subscription allowance.

Set `SWARMELING_HOME` to an absolute private directory to move the database from `~/.swarmeling`. This variable is intended for the launching user and tests.
